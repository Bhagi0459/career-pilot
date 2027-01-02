using System.ComponentModel.DataAnnotations;

namespace CareerPilot.Api.Dtos;

public sealed class RegisterRequest
{
    [Required, MaxLength(100)]
    public string DisplayName { get; init; } = string.Empty;

    [Required, EmailAddress]
    public string Email { get; init; } = string.Empty;

    [Required, MinLength(8), MaxLength(128)]
    public string Password { get; init; } = string.Empty;
}

public sealed class LoginRequest
{
    [Required, EmailAddress]
    public string Email { get; init; } = string.Empty;

    [Required, MaxLength(128)]
    public string Password { get; init; } = string.Empty;

    /// <summary>Set when signing in to connect a Google account that has the same email.</summary>
    [MaxLength(4096)]
    public string? GoogleCredential { get; init; }
}

public sealed class GoogleSignInRequest
{
    [Required, MaxLength(4096)]
    public string Credential { get; init; } = string.Empty;
}

public record AuthResponse(string Token, string RefreshToken, string Email, string DisplayName, DateTime ExpiresAt);

public sealed class ForgotPasswordRequest
{
    [Required, EmailAddress]
    public string Email { get; init; } = string.Empty;
}

public sealed class ResetPasswordRequest
{
    [Required, MaxLength(200)]
    public string Token { get; init; } = string.Empty;

    [Required, MinLength(8), MaxLength(128)]
    public string NewPassword { get; init; } = string.Empty;
}

public sealed class RefreshRequest
{
    [Required, MaxLength(200)]
    public string RefreshToken { get; init; } = string.Empty;
}
