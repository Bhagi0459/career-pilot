using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Nodes;

namespace CareerPilot.Api.Services;

public interface ILlmClient
{
    bool IsConfigured { get; }

    /// <summary>Sends one chat completion and returns the assistant message (content and/or tool_calls).</summary>
    Task<JsonObject> CompleteAsync(JsonArray messages, JsonArray? tools, CancellationToken cancellationToken);
}

/// <summary>The provider was unreachable, refused the request, or answered with something unusable.</summary>
public class LlmException(string message, Exception? inner = null) : Exception(message, inner);

/// <summary>Every model is over its rate limit for now.</summary>
public class LlmBusyException() : LlmException("AI provider is rate limited.");

/// <summary>
/// Talks to any OpenAI-compatible chat completions API (Groq by default). The key only ever lives
/// on the server - the browser calls our own /api/ai endpoints, never the provider.
/// </summary>
public class LlmClient(HttpClient http, IConfiguration configuration, ILogger<LlmClient> logger) : ILlmClient
{
    private static readonly TimeSpan MaxWait = TimeSpan.FromSeconds(20);

    private string? ApiKey => configuration["Ai:ApiKey"];

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ApiKey);

    public async Task<JsonObject> CompleteAsync(JsonArray messages, JsonArray? tools, CancellationToken cancellationToken)
    {
        var body = new JsonObject
        {
            ["model"] = configuration["Ai:Model"],
            ["temperature"] = 0.3,
            ["messages"] = messages.DeepClone()
        };

        // Groq rejects JSON mode combined with tools, so a request is one or the other.
        if (tools is null)
        {
            body["response_format"] = new JsonObject { ["type"] = "json_object" };
        }
        else
        {
            body["tools"] = tools.DeepClone();
        }

        if (configuration["Ai:ReasoningEffort"] is { Length: > 0 } effort)
        {
            body["reasoning_effort"] = effort;
        }

        try
        {
            using var response = await SendAsync(body, cancellationToken);
            if (response.StatusCode == HttpStatusCode.TooManyRequests) throw new LlmBusyException();
            if (!response.IsSuccessStatusCode)
            {
                // Status only: the provider's error body can echo the prompt, which holds user data.
                logger.LogWarning("AI provider returned {StatusCode}", (int)response.StatusCode);
                throw new LlmException($"AI provider returned {(int)response.StatusCode}.");
            }

            var json = await response.Content.ReadFromJsonAsync<JsonObject>(cancellationToken);
            return json?["choices"]?[0]?["message"] as JsonObject
                ?? throw new LlmException("AI provider returned no message.");
        }
        catch (Exception ex) when (ex is HttpRequestException or System.Text.Json.JsonException or InvalidOperationException or ArgumentOutOfRangeException
            || (ex is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            throw new LlmException("AI provider could not be reached.", ex);
        }
    }

    // The provider counts each model's rate limit separately, so a busy model hands over to the
    // fallback. Only when both are busy is it worth waiting, and only for as long as a person would.
    private async Task<HttpResponseMessage> SendAsync(JsonObject body, CancellationToken cancellationToken)
    {
        var response = await PostAsync(body, cancellationToken);
        if (response.StatusCode == HttpStatusCode.TooManyRequests && configuration["Ai:FallbackModel"] is { Length: > 0 } fallback)
        {
            response.Dispose();
            body["model"] = fallback;
            response = await PostAsync(body, cancellationToken);
        }

        if (response.StatusCode == HttpStatusCode.TooManyRequests
            && response.Headers.RetryAfter?.Delta is { } wait && wait <= MaxWait)
        {
            response.Dispose();
            await Task.Delay(wait, cancellationToken);
            response = await PostAsync(body, cancellationToken);
        }

        return response;
    }

    private async Task<HttpResponseMessage> PostAsync(JsonObject body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"{configuration["Ai:BaseUrl"]}/chat/completions")
        {
            Content = JsonContent.Create(body)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", ApiKey);
        return await http.SendAsync(request, cancellationToken);
    }
}
