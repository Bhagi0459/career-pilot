using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using CareerPilot.Api.Data;
using CareerPilot.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace CareerPilot.Api.Tests;

public class DemoAndStatusTests(CustomWebApplicationFactory factory) : IClassFixture<CustomWebApplicationFactory>
{
    [Fact]
    public async Task Demo_GivesEachVisitorTheirOwnSampleData()
    {
        var first = await DemoClientAsync(factory);
        var second = await DemoClientAsync(factory);

        var firstIds = await ApplicationIdsAsync(first);
        var secondIds = await ApplicationIdsAsync(second);

        Assert.NotEmpty(firstIds);
        Assert.Equal(firstIds.Count, secondIds.Count);
        Assert.Empty(firstIds.Intersect(secondIds));
    }

    [Fact]
    public async Task Demo_RemovesOnlyExpiredDemoUsers()
    {
        var expiredDemo = $"{Guid.NewGuid():N}{DemoData.EmailDomain}";
        var freshDemo = $"{Guid.NewGuid():N}{DemoData.EmailDomain}";
        var realUser = $"{Guid.NewGuid():N}@example.com";
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Users.AddRange(
                new User { Email = expiredDemo, DisplayName = "x", PasswordHash = "x", CreatedAt = DateTime.UtcNow.AddDays(-2) },
                new User { Email = freshDemo, DisplayName = "x", PasswordHash = "x" },
                new User { Email = realUser, DisplayName = "x", PasswordHash = "x", CreatedAt = DateTime.UtcNow.AddDays(-2) });
            await db.SaveChangesAsync();
        }

        await DemoClientAsync(factory);

        using var check = factory.Services.CreateScope();
        var emails = await check.ServiceProvider.GetRequiredService<AppDbContext>().Users.Select(u => u.Email).ToListAsync();
        Assert.DoesNotContain(expiredDemo, emails);
        Assert.Contains(freshDemo, emails);
        Assert.Contains(realUser, emails);
    }

    [Fact]
    public async Task UpdateStatus_ChangesOnlyTheStatus_AndOnlyForTheOwner()
    {
        var owner = await DemoClientAsync(factory);
        var other = await DemoClientAsync(factory);
        var id = (await ApplicationIdsAsync(owner))[0];
        var before = await owner.GetFromJsonAsync<JsonElement>($"/api/applications/{id}");

        Assert.Equal(HttpStatusCode.NotFound, (await other.PatchAsJsonAsync($"/api/applications/{id}/status", new { status = "Rejected" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await owner.PatchAsJsonAsync($"/api/applications/{id}/status", new { status = "Offer" })).StatusCode);

        var after = await owner.GetFromJsonAsync<JsonElement>($"/api/applications/{id}");
        Assert.Equal("Offer", after.GetProperty("status").GetString());
        Assert.Equal(before.GetProperty("notes").ToString(), after.GetProperty("notes").ToString());
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("""{"status":"Nope"}""")]
    [InlineData("""{"status":99}""")]
    public async Task UpdateStatus_RejectsAnInvalidStatus(string body)
    {
        var client = await DemoClientAsync(factory);
        var id = (await ApplicationIdsAsync(client))[0];

        var response = await client.PatchAsync($"/api/applications/{id}/status", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    internal static async Task<HttpClient> DemoClientAsync(CustomWebApplicationFactory factory)
    {
        var client = factory.CreateClient();
        var response = await client.PostAsync("/api/auth/demo", null);
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body.GetProperty("token").GetString());
        return client;
    }

    internal static async Task<List<int>> ApplicationIdsAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<JsonElement>("/api/applications/all")).EnumerateArray().Select(a => a.GetProperty("id").GetInt32()).ToList();
}
