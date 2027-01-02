using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using CareerPilot.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

namespace CareerPilot.Api.Tests;

/// <summary>Accepts "subject|email" as a valid token, so no test ever calls Google.</summary>
public class FakeGoogle : IGoogleTokenVerifier
{
    public Task<GoogleAccount?> VerifyAsync(string credential) =>
        Task.FromResult(credential.Split('|') is [var subject, var email] ? new GoogleAccount(subject, email, "Asha") : null);
}

public class GoogleFactory : CustomWebApplicationFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IGoogleTokenVerifier>();
            services.AddSingleton<IGoogleTokenVerifier, FakeGoogle>();
        });
    }
}

public class GoogleSignInTests : IDisposable
{
    private const string Email = "asha@example.com";
    private const string Password = "Password123!";
    private readonly GoogleFactory _factory = new();
    private readonly HttpClient _client;

    public GoogleSignInTests() => _client = _factory.CreateClient();

    public void Dispose()
    {
        _factory.Dispose();
        GC.SuppressFinalize(this);
    }

    private Task<HttpResponseMessage> GoogleAsync(string credential) => _client.PostAsJsonAsync("/api/auth/google", new { credential });

    private Task<HttpResponseMessage> RegisterAsync(string email) =>
        _client.PostAsJsonAsync("/api/auth/register", new { displayName = "Asha", email, password = Password });

    [Fact]
    public async Task FirstSignInCreatesTheAccount_AndTheNextOneReusesIt()
    {
        Assert.Equal(HttpStatusCode.OK, (await GoogleAsync($"g1|{Email}")).StatusCode);

        // Google can change an account's email; its subject stays the same.
        var again = await (await GoogleAsync("g1|renamed@example.com")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(Email, again.GetProperty("email").GetString());
    }

    [Fact]
    public async Task RegisteringAnEmailThatGoogleAlreadyCreated_IsRefused()
    {
        await GoogleAsync($"g1|{Email}");
        Assert.Equal(HttpStatusCode.Conflict, (await RegisterAsync("ASHA@example.com")).StatusCode);
    }

    [Fact]
    public async Task APasswordAccount_IsConnectedOnlyAfterItsPasswordIsEntered()
    {
        await RegisterAsync(Email);
        Assert.Equal(HttpStatusCode.Conflict, (await GoogleAsync($"g1|{Email}")).StatusCode);

        var linked = await _client.PostAsJsonAsync("/api/auth/login", new { email = Email, password = Password, googleCredential = $"g1|{Email}" });
        Assert.Equal(HttpStatusCode.OK, linked.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await GoogleAsync($"g1|{Email}")).StatusCode);
    }

    [Fact]
    public async Task ConnectingAGoogleAccountWithAnotherEmail_IsRefused()
    {
        await RegisterAsync(Email);
        var response = await _client.PostAsJsonAsync("/api/auth/login", new { email = Email, password = Password, googleCredential = "g2|other@example.com" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task AnUntrustedToken_IsRefused()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await GoogleAsync("forged")).StatusCode);

        using var real = new CustomWebApplicationFactory();
        var response = await real.CreateClient().PostAsJsonAsync("/api/auth/google", new { credential = "a.b.c" });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
