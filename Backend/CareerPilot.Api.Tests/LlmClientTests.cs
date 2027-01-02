using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using CareerPilot.Api.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace CareerPilot.Api.Tests;

public class LlmClientTests
{
    /// <summary>A provider where the listed models are rate limited.</summary>
    private sealed class Provider(params string[] busy) : HttpMessageHandler
    {
        public List<string> Models { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var model = JsonNode.Parse(await request.Content!.ReadAsStringAsync(cancellationToken))!["model"]!.ToString();
            Models.Add(model);
            if (!busy.Contains(model))
            {
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("""{"choices":[{"message":{"content":"hi"}}]}""") };
            }
            var limited = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            limited.Headers.RetryAfter = new RetryConditionHeaderValue(TimeSpan.Zero);
            return limited;
        }
    }

    private static Task<JsonObject> AskAsync(Provider provider) => new LlmClient(
        new HttpClient(provider),
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Ai:ApiKey"] = "k", ["Ai:BaseUrl"] = "https://ai.test", ["Ai:Model"] = "big", ["Ai:FallbackModel"] = "small"
        }).Build(),
        NullLogger<LlmClient>.Instance).CompleteAsync([], null, CancellationToken.None);

    [Fact]
    public async Task ABusyModel_HandsOverToTheFallback()
    {
        var provider = new Provider("big");
        Assert.Equal("hi", (await AskAsync(provider))["content"]!.ToString());
        Assert.Equal(["big", "small"], provider.Models);
    }

    [Fact]
    public async Task WhenEveryModelStaysBusy_ItSaysSo()
    {
        var provider = new Provider("big", "small");
        await Assert.ThrowsAsync<LlmBusyException>(() => AskAsync(provider));
        Assert.Equal(3, provider.Models.Count);
    }
}
