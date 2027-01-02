using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace CareerPilot.Api.Services;

public record GoogleAccount(string Subject, string Email, string Name);

public interface IGoogleTokenVerifier
{
    /// <summary>Returns the account behind a Google ID token, or null if the token can't be trusted.</summary>
    Task<GoogleAccount?> VerifyAsync(string credential);
}

/// <summary>Checks the token's signature against Google's published keys, its expiry, and that it was issued for this app.</summary>
public class GoogleTokenVerifier(IConfiguration configuration, ILogger<GoogleTokenVerifier> logger) : IGoogleTokenVerifier
{
    // Downloads and caches Google's signing keys, which rotate.
    private readonly ConfigurationManager<OpenIdConnectConfiguration> _google = new(
        "https://accounts.google.com/.well-known/openid-configuration",
        new OpenIdConnectConfigurationRetriever(), new HttpDocumentRetriever());

    public async Task<GoogleAccount?> VerifyAsync(string credential)
    {
        var clientId = configuration["Google:ClientId"];
        if (string.IsNullOrWhiteSpace(clientId)) return null;

        try
        {
            var result = await new JsonWebTokenHandler().ValidateTokenAsync(credential, new TokenValidationParameters
            {
                ConfigurationManager = _google,
                ValidIssuers = ["https://accounts.google.com", "accounts.google.com"],
                ValidAudience = clientId,
                ValidAlgorithms = [SecurityAlgorithms.RsaSha256]
            });
            if (!result.IsValid) return null;

            string? Claim(string type) => result.Claims.TryGetValue(type, out var value) ? value?.ToString()?.Trim() : null;
            var email = Claim("email")?.ToLowerInvariant();
            var verified = Claim("email_verified");
            if (string.IsNullOrEmpty(email) || !string.Equals(verified, "true", StringComparison.OrdinalIgnoreCase)) return null;

            var name = Claim("name");
            if (string.IsNullOrEmpty(name)) name = email.Split('@')[0];
            return new GoogleAccount(result.Claims["sub"].ToString()!, email, name.Length > 100 ? name[..100] : name);
        }
        catch (InvalidOperationException ex)
        {
            logger.LogWarning(ex, "Google's signing keys could not be loaded");
            return null;
        }
    }
}
