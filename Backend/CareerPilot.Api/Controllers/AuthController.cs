using System.Security.Cryptography;
using System.Text;
using CareerPilot.Api.Data;
using CareerPilot.Api.Dtos;
using CareerPilot.Api.Models;
using CareerPilot.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace CareerPilot.Api.Controllers;

[ApiController]
[Route("api/auth")]
[EnableRateLimiting("auth")]
public class AuthController(
    AppDbContext db,
    ITokenService tokenService,
    IPasswordResetEmailSender resetEmailSender,
    IGoogleTokenVerifier google,
    IConfiguration configuration) : ControllerBase
{
    private const int ResetTokenExpiryMinutes = 30;
    private const int RefreshTokenExpiryDays = 30;
    private const int DemoLifetimeHours = 24;
    private const string DuplicateEmailMessage = "An account with this email already exists. Try resetting your password instead.";
    private const string GoogleNeedsPasswordMessage = "You already have an account with this email. Enter its password once to connect Google.";
    private const string InvalidRefreshTokenMessage = "Invalid or expired refresh token.";

    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var displayName = request.DisplayName.Trim();

        if (displayName.Length == 0)
        {
            return BadRequest(new { message = "Display name can't be blank." });
        }

        if (await db.Users.AnyAsync(u => u.Email == normalizedEmail))
        {
            return Conflict(new { message = DuplicateEmailMessage });
        }

        var user = new User
        {
            Email = normalizedEmail,
            DisplayName = displayName,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password)
        };

        db.Users.Add(user);

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Email is the only unique value set here, so a DbUpdateException here means a
            // concurrent request for this same not-yet-existing email won the race between our
            // AnyAsync check above and this insert. Surface the same friendly conflict instead of
            // letting the exception reach the global handler as an opaque 500.
            return Conflict(new { message = DuplicateEmailMessage });
        }

        var (token, expiresAt) = tokenService.CreateToken(user);
        var refreshToken = await IssueRefreshTokenAsync(user);
        await db.SaveChangesAsync();
        return Ok(new AuthResponse(token, refreshToken, user.Email, user.DisplayName, expiresAt));
    }

    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == normalizedEmail);

        if (user is null || !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Invalid email or password." });
        }

        if (request.GoogleCredential is not null)
        {
            var account = await google.VerifyAsync(request.GoogleCredential);
            if (account is null || account.Email != user.Email || (user.GoogleSubject ?? account.Subject) != account.Subject)
            {
                return BadRequest(new { message = "That Google account could not be connected. Please try Google sign-in again." });
            }
            user.GoogleSubject = account.Subject;
        }

        var (token, expiresAt) = tokenService.CreateToken(user);
        var refreshToken = await IssueRefreshTokenAsync(user);
        await db.SaveChangesAsync();
        return Ok(new AuthResponse(token, refreshToken, user.Email, user.DisplayName, expiresAt));
    }

    // Signs in with Google, creating the account on first use. An email that already has a password
    // account is never linked on Google's word alone: sign-up doesn't verify emails, so someone else
    // may have registered that address and would keep password access. The password proves ownership.
    [HttpPost("google")]
    public async Task<ActionResult<AuthResponse>> Google(GoogleSignInRequest request)
    {
        var account = await google.VerifyAsync(request.Credential);
        if (account is null)
        {
            return Unauthorized(new { message = "Google sign-in didn't work. Please try again." });
        }

        var user = await db.Users.SingleOrDefaultAsync(u => u.GoogleSubject == account.Subject);
        if (user is null)
        {
            if (await db.Users.AnyAsync(u => u.Email == account.Email))
            {
                return Conflict(new { message = GoogleNeedsPasswordMessage, email = account.Email });
            }

            user = new User
            {
                Email = account.Email,
                DisplayName = account.Name,
                GoogleSubject = account.Subject,
                // Nobody knows this password; "Forgot password" can set a real one later.
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(GenerateOpaqueToken())
            };
            db.Users.Add(user);

            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // A concurrent request created this account first.
                return Conflict(new { message = "Please try Google sign-in again." });
            }
        }

        var (token, expiresAt) = tokenService.CreateToken(user);
        var refreshToken = await IssueRefreshTokenAsync(user);
        await db.SaveChangesAsync();
        return Ok(new AuthResponse(token, refreshToken, user.Email, user.DisplayName, expiresAt));
    }

    // Gives a visitor their own throwaway account with sample data, so nobody has to sign up to look
    // around and one visitor's edits never show up for the next.
    [HttpPost("demo")]
    public async Task<ActionResult<AuthResponse>> Demo()
    {
        await RemoveExpiredDemoUsersAsync();

        var user = DemoData.CreateUser();
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var (token, expiresAt) = tokenService.CreateToken(user);
        var refreshToken = await IssueRefreshTokenAsync(user);
        await db.SaveChangesAsync();
        return Ok(new AuthResponse(token, refreshToken, user.Email, user.DisplayName, expiresAt));
    }

    // Exchanges a still-valid refresh token for a new access token, rotating the refresh token
    // in the same call so a stolen-but-unused refresh token stops working the moment the
    // legitimate client refreshes first.
    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh(RefreshRequest request)
    {
        var tokenHash = HashToken(request.RefreshToken);
        var storedToken = await db.RefreshTokens
            .Include(t => t.User)
            .SingleOrDefaultAsync(t => t.TokenHash == tokenHash);

        if (storedToken is null || storedToken.ExpiresAt < DateTime.UtcNow)
        {
            return Unauthorized(new { message = InvalidRefreshTokenMessage });
        }

        if (storedToken.RevokedAt is not null)
        {
            // This exact token was already rotated away or logged out, and yet it's being
            // presented again - that's the signature of a stolen refresh token being replayed.
            // Kill every other active refresh token for this user as a precaution and force a
            // fresh login everywhere.
            var activeTokens = await db.RefreshTokens
                .Where(t => t.UserId == storedToken.UserId && t.RevokedAt == null)
                .ToListAsync();
            foreach (var active in activeTokens)
            {
                active.RevokedAt = DateTime.UtcNow;
            }
            await db.SaveChangesAsync();

            return Unauthorized(new { message = InvalidRefreshTokenMessage });
        }

        storedToken.RevokedAt = DateTime.UtcNow;

        var (accessToken, expiresAt) = tokenService.CreateToken(storedToken.User);
        var newRefreshToken = await IssueRefreshTokenAsync(storedToken.User);

        await db.SaveChangesAsync();

        return Ok(new AuthResponse(accessToken, newRefreshToken, storedToken.User.Email, storedToken.User.DisplayName, expiresAt));
    }

    // No [Authorize] here on purpose - the access token may already be expired by the time the
    // user logs out, and revoking the session only needs the refresh token, not a valid JWT.
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(RefreshRequest request)
    {
        var tokenHash = HashToken(request.RefreshToken);
        var storedToken = await db.RefreshTokens.SingleOrDefaultAsync(t => t.TokenHash == tokenHash);

        if (storedToken is not null && storedToken.RevokedAt is null)
        {
            storedToken.RevokedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }

        return NoContent();
    }

    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == normalizedEmail);

        // Only do the work (and only send an email) when the account actually exists, but always
        // return the same response either way - otherwise the response timing/content becomes an
        // oracle an attacker can use to enumerate registered emails.
        if (user is not null)
        {
            var rawToken = GenerateOpaqueToken();

            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                UserId = user.Id,
                TokenHash = HashToken(rawToken),
                ExpiresAt = DateTime.UtcNow.AddMinutes(ResetTokenExpiryMinutes)
            });
            await db.SaveChangesAsync();

            var baseUrl = (configuration["Frontend:BaseUrl"] ?? "http://localhost:4200").TrimEnd('/');
            var resetUrl = $"{baseUrl}/reset-password?token={Uri.EscapeDataString(rawToken)}";
            await resetEmailSender.SendAsync(user.Email, resetUrl);
        }

        return Ok(new { message = "If an account exists for that email, we've sent a link to reset the password." });
    }

    [HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
    {
        var tokenHash = HashToken(request.Token);
        var resetToken = await db.PasswordResetTokens
            .Include(t => t.User)
            .SingleOrDefaultAsync(t => t.TokenHash == tokenHash);

        if (resetToken is null || resetToken.UsedAt is not null || resetToken.ExpiresAt < DateTime.UtcNow)
        {
            return BadRequest(new { message = "This password reset link is invalid or has expired." });
        }

        resetToken.User.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
        resetToken.UsedAt = DateTime.UtcNow;

        // A user could have requested several reset emails before using one; once any of them is
        // redeemed, the rest must stop working so an old, still-unread email can't reset the
        // password again later.
        var otherOutstandingTokens = await db.PasswordResetTokens
            .Where(t => t.UserId == resetToken.UserId && t.Id != resetToken.Id && t.UsedAt == null)
            .ToListAsync();
        foreach (var other in otherOutstandingTokens)
        {
            other.UsedAt = DateTime.UtcNow;
        }

        // A password reset means the old password (and whatever guessed/leaked it) should no
        // longer be able to keep an existing session alive via its refresh token either.
        var activeRefreshTokens = await db.RefreshTokens
            .Where(t => t.UserId == resetToken.UserId && t.RevokedAt == null)
            .ToListAsync();
        foreach (var refreshToken in activeRefreshTokens)
        {
            refreshToken.RevokedAt = DateTime.UtcNow;
        }

        await db.SaveChangesAsync();

        return NoContent();
    }

    // Runs on each demo sign-in instead of on a timer: demo rows only pile up when demos are started.
    private async Task RemoveExpiredDemoUsersAsync()
    {
        var cutoff = DateTime.UtcNow.AddHours(-DemoLifetimeHours);
        db.Users.RemoveRange(await db.Users
            .Where(u => u.Email.EndsWith(DemoData.EmailDomain) && u.CreatedAt < cutoff)
            .Take(50)
            .ToListAsync());

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateConcurrencyException)
        {
            // Another demo sign-in is removing the same rows; let it finish the job.
            db.ChangeTracker.Clear();
        }
    }

    private async Task<string> IssueRefreshTokenAsync(User user)
    {
        var rawToken = GenerateOpaqueToken();

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = HashToken(rawToken),
            ExpiresAt = DateTime.UtcNow.AddDays(RefreshTokenExpiryDays)
        });

        return rawToken;
    }

    private static string GenerateOpaqueToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=');
    }

    private static string HashToken(string rawToken)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(hash);
    }
}
