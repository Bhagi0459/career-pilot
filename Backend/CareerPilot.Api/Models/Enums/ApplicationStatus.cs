namespace CareerPilot.Api.Models.Enums;

public enum ApplicationStatus
{
    Applied,
    Interviewing,
    Rejected,
    Offer,
    // Last, because the database stores these as numbers.
    Saved
}
