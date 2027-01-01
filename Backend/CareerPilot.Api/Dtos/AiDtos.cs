using System.ComponentModel.DataAnnotations;
using CareerPilot.Api.Models.Enums;

namespace CareerPilot.Api.Dtos;

public record AiStatusResponse(bool Enabled);

public sealed class ParseJobRequest
{
    [Required, MinLength(40), MaxLength(12000)]
    public string Text { get; init; } = string.Empty;
}

public record ParsedJobResponse(
    string? RoleTitle, string? Company, string? Country, WorkMode? WorkMode,
    string? Salary, string? Benefits, string? Summary);

public sealed class ResumeMatchRequest
{
    [Required, MinLength(100), MaxLength(15000)]
    public string Resume { get; init; } = string.Empty;

    [Required, MinLength(40), MaxLength(12000)]
    public string JobDescription { get; init; } = string.Empty;
}

public record ResumeMatchResponse(
    int Score, string Summary, IReadOnlyList<string> Matched,
    IReadOnlyList<string> Missing, IReadOnlyList<string> Suggestions);

public sealed class ApplicationAiRequest
{
    [Required]
    public int ApplicationId { get; init; }
}

public record InterviewQuestion(string Question, string Hint);

public record InterviewQuestionsResponse(IReadOnlyList<InterviewQuestion> Questions);

public record FollowUpEmailResponse(string Subject, string Body);

public sealed class AgentMessage
{
    [Required, RegularExpression("^(user|assistant)$")]
    public string Role { get; init; } = string.Empty;

    [Required, MaxLength(4000)]
    public string Content { get; init; } = string.Empty;
}

public sealed class AgentRequest
{
    [Required, MinLength(1), MaxLength(12)]
    public IReadOnlyList<AgentMessage> Messages { get; init; } = [];
}

public enum AgentActionType
{
    CreateFollowUp,
    ChangeStatus
}

/// <summary>A change the agent suggests. Nothing is saved until the user approves it in the UI.</summary>
public record AgentAction(
    AgentActionType Type, int ApplicationId, string RoleTitle, string CompanyName,
    string? Note, DateTime? DueDate, ApplicationStatus? Status);

public record AgentResponse(string Reply, IReadOnlyList<AgentAction> Actions);
