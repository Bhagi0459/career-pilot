using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using CareerPilot.Api.Data;
using CareerPilot.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Scalar.AspNetCore;

// WebApplication.CreateBuilder wires up appsettings.json / appsettings.{Environment}.json with
// reloadOnChange: true by default, which registers a FileSystemWatcher (an inotify watch, on
// Linux) per file - during CreateBuilder's own internal setup, before it even returns. That's
// meant for "edit the config file while the app is running" - completely pointless in this
// container, where appsettings.json is baked in at build time and never changes for the life of a
// deploy. It's actively harmful on Render specifically: every restart (crash, redeploy, waking
// from the free tier's sleep) can leave old watches behind without releasing them, and once the
// container's inotify quota (128) fills up, the app crashes with `IOException: the configured
// user limit (128) on the number of inotify instances has been reached` on every subsequent
// startup attempt, before it can even open a port. A previous fix replaced the JSON sources in
// builder.Configuration.Sources with reloadOnChange: false copies, but that ran too late - the
// watcher for the *first* startup attempt is already registered inside CreateBuilder(args) itself,
// so that code never got a chance to run before the crash. This setting is read by CreateBuilder
// while it builds the default sources, so it has to be set before that call, not after -
// disabling it there stops the watch from ever being registered in the first place.
Environment.SetEnvironmentVariable("DOTNET_hostBuilder:reloadConfigOnChange", "false");

var builder = WebApplication.CreateBuilder(args);

// Render (and most PaaS hosts) assign the container a port at runtime via PORT and route
// external traffic to it; ASP.NET Core doesn't read that variable on its own, so without this the
// app keeps listening on its build-time default and the platform's health checks can never reach
// it. Falls back to Kestrel's normal default when running locally, where PORT isn't set.
var port = builder.Configuration["PORT"];
if (!string.IsNullOrEmpty(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException(
        "Connection string 'DefaultConnection' is not configured. " +
        "Set it locally with `dotnet user-secrets set \"ConnectionStrings:DefaultConnection\" \"<neon-connection-string>\"`, " +
        "or via the ConnectionStrings__DefaultConnection environment variable in production.");

builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "Jwt:Key is not configured. Set it locally with `dotnet user-secrets set \"Jwt:Key\" \"<a-long-random-secret>\"`, " +
        "or via the Jwt__Key environment variable in production.");
var jwtIssuer = builder.Configuration["Jwt:Issuer"] ?? "CareerPilot.Api";
var jwtAudience = builder.Configuration["Jwt:Audience"] ?? "CareerPilot.Client";

builder.Services.AddSingleton<ITokenService, TokenService>();

// Ai:ApiKey is optional: without it the AI endpoints answer 503 and the rest of the app is unaffected.
builder.Services.AddSingleton<IGoogleTokenVerifier, GoogleTokenVerifier>();
builder.Services.AddHttpClient<ILlmClient, LlmClient>(client => client.Timeout = TimeSpan.FromSeconds(45));
builder.Services.AddScoped<CareerAgent>();

var smtpConfigured = !string.IsNullOrEmpty(builder.Configuration["Email:Host"])
    && !string.IsNullOrEmpty(builder.Configuration["Email:Username"])
    && !string.IsNullOrEmpty(builder.Configuration["Email:Password"]);

if (builder.Environment.IsDevelopment())
{
    builder.Services.AddScoped<IPasswordResetEmailSender, DevLoggingPasswordResetEmailSender>();
}
else if (smtpConfigured)
{
    builder.Services.AddScoped<IPasswordResetEmailSender, SmtpPasswordResetEmailSender>();
}
else
{
    // Email:Host / Email:Username / Email:Password aren't set (e.g. the corresponding
    // Email__Host / Email__Username / Email__Password env vars are missing in this
    // deployment) - fall back to a safe no-op instead of crashing at startup.
    builder.Services.AddScoped<IPasswordResetEmailSender, UnconfiguredPasswordResetEmailSender>();
}

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtIssuer,
            ValidateAudience = true,
            ValidAudience = jwtAudience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(2)
        };
    });

builder.Services.AddAuthorization();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:4200"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngular", policy =>
    {
        if (builder.Environment.IsDevelopment())
        {
            // `ng serve` can be reached as either localhost or 127.0.0.1, over http or (with
            // --ssl) https, and on a port other than 4200 if that one's taken. Matching only the
            // single configured origin silently breaks the moment the browser uses a different
            // variant - the preflight still returns 204 (CORS middleware always answers OPTIONS
            // that way), but without an Access-Control-Allow-Origin header, so the follow-up
            // request gets blocked client-side. Validate against loopback hosts instead of a
            // fixed string; this is still an explicit allow-list check, not AllowAnyOrigin, and
            // only applies in Development.
            policy.SetIsOriginAllowed(origin =>
                Uri.TryCreate(origin, UriKind.Absolute, out var originUri) &&
                originUri.Host is "localhost" or "127.0.0.1");
        }
        else
        {
            policy.WithOrigins(allowedOrigins);
        }

        policy.AllowAnyHeader().AllowAnyMethod();
    });
});

// AuthController is the only public, unauthenticated surface in this API - register, login,
// refresh, and forgot-password all let an anonymous caller trigger real work (a BCrypt hash, a
// database write, an email send) with nothing but an IP address to identify them. Without a
// limiter, that's an open door for credential stuffing against /login, mailbombing a victim via
// /forgot-password, or just running the server's CPU up. One shared "auth" policy, keyed by
// remote IP, caps this at a level generous enough for a real user (including typo/retry) but
// well below anything useful for automated abuse. The limit is read from IConfiguration inside
// the policy factory (called lazily, per request) rather than captured once into a local up
// here - captured-at-startup would run before the test host finishes merging in
// per-test-class configuration overrides, so a test-specific limit would never be seen.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { message = "Too many requests. Please wait a moment and try again." },
            cancellationToken);
    };

    options.AddPolicy("auth", httpContext =>
    {
        var configuration = httpContext.RequestServices.GetRequiredService<IConfiguration>();
        var permitLimit = configuration.GetValue<int?>("RateLimiting:Auth:PermitLimit") ?? 10;
        var windowSeconds = configuration.GetValue<int?>("RateLimiting:Auth:WindowSeconds") ?? 60;

        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromSeconds(windowSeconds),
                QueueLimit = 0
            });
    });

    // Keyed by IP, not user: anyone can start any number of demo accounts, and every AI call spends
    // from the same provider quota.
    options.AddPolicy("ai", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        partitionKey: httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        factory: _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = httpContext.RequestServices.GetRequiredService<IConfiguration>()
                .GetValue<int?>("RateLimiting:Ai:PermitLimit") ?? 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));
});

builder.Services.AddProblemDetails();

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, context, cancellationToken) =>
    {
        document.Components ??= new();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter a valid JWT token (no 'Bearer ' prefix needed)."
        };
        return Task.CompletedTask;
    });
});

var app = builder.Build();

// Render terminates TLS at its edge and forwards plain HTTP to the container, marking the
// original scheme via X-Forwarded-Proto. Without this, UseHttpsRedirection below has no way to
// know the request was already HTTPS and would 307-redirect every request, which the proxy then
// forwards right back as HTTP again - an infinite redirect loop. Clearing the known
// networks/proxies list is safe here because the container has no public inbound path other than
// through Render's own edge proxy.
var forwardedHeadersOptions = new ForwardedHeadersOptions
{
    ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
};
// KnownIPNetworks/KnownProxies default to loopback-only, which would ignore headers set by
// Render's proxy. Object-initializer `{ }` on these properties would call Add() zero times and
// leave the loopback-only defaults in place, so they have to be cleared explicitly instead.
forwardedHeadersOptions.KnownIPNetworks.Clear();
forwardedHeadersOptions.KnownProxies.Clear();
app.UseForwardedHeaders(forwardedHeadersOptions);

// Unauthenticated liveness/readiness probe for Render's health checks - no CORS or auth concerns
// since it's called server-to-server, not from the browser.
app.MapGet("/health", () => Results.Ok(new { status = "healthy" }));

// UseExceptionHandler's default (parameterless) behavior writes the ProblemDetails response
// inline from within its own catch block, after calling Response.Clear() - which wipes any
// headers set by middleware earlier in the pipeline, including the CORS headers UseCors would
// have added. Without this branch, an unhandled exception (e.g. a transient database blip)
// produces a response with no Access-Control-Allow-Origin header, which the browser reports as a
// CORS failure instead of surfacing the real 500 to the frontend. Re-running UseCors inside the
// error branch ensures 5xx responses still carry the right CORS headers.
app.UseExceptionHandler(errorApp =>
{
    errorApp.UseCors("AllowAngular");
    errorApp.Run(async context =>
    {
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        var problemDetailsService = context.RequestServices.GetService<IProblemDetailsService>();
        if (problemDetailsService is not null)
        {
            await problemDetailsService.WriteAsync(new ProblemDetailsContext { HttpContext = context });
        }
    });
});

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference(); // interactive docs at /scalar/v1
}
else
{
    // Local dev (Kestrel with only an http:// endpoint) has no https port to redirect
    // to, which just produces a startup warning. Production (Render, behind a proxy
    // that terminates TLS) keeps this middleware.
    app.UseHttpsRedirection();
}

app.UseCors("AllowAngular");

app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

// Exposes the implicit Program class to WebApplicationFactory<Program> in the test project.
public partial class Program;
