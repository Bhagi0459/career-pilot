using CareerPilot.Api.Models;
using CareerPilot.Api.Models.Enums;

namespace CareerPilot.Api.Data;

/// <summary>Sample records for a "Try demo" visitor. Every company and person here is made up.</summary>
public static class DemoData
{
    // .invalid is reserved (RFC 2606), so a real sign-up can never own an address here.
    public const string EmailDomain = "@demo.invalid";

    public static User CreateUser()
    {
        var today = DateTime.UtcNow.Date;
        var user = new User
        {
            Email = $"{Guid.NewGuid():N}{EmailDomain}",
            DisplayName = "Demo User",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString())
        };

        var northwind = Add("Northwind Health", "Senior Angular Developer", ApplicationStatus.Interviewing, 12, WorkMode.Remote, "Angular, .NET and SQL Server. Patient scheduling product.");
        var lumen = Add("Lumen Analytics", "Full Stack Engineer", ApplicationStatus.Interviewing, 18, WorkMode.Hybrid, "Dashboards in Angular on an ASP.NET Core API.");
        var brightpay = Add("BrightPay", "AI Full Stack Developer", ApplicationStatus.Offer, 34, WorkMode.Remote, "Adding LLM features to a payments console.");
        var orbit = Add("Orbit Commerce", "Lead Frontend Engineer", ApplicationStatus.Offer, 40, WorkMode.Hybrid, "Storefront platform team.");
        Add("Kestrel Labs", ".NET Backend Engineer", ApplicationStatus.Applied, 3, WorkMode.Remote, "Microservices and PostgreSQL.");
        var fernway = Add("Fernway", "AI Engineer", ApplicationStatus.Applied, 9, WorkMode.Onsite, "RAG search over support documents.");
        Add("Tidal Software", "Software Engineer II", ApplicationStatus.Applied, 15, WorkMode.Remote, null);
        Add("Cobalt Systems", "UI Engineer", ApplicationStatus.Rejected, 29, WorkMode.Onsite, "Asked for more design-system experience.");
        Add("Maple Grid", "Frontend Developer", ApplicationStatus.Rejected, 45, WorkMode.Hybrid, null);

        brightpay.Salary = "$95k + 10% bonus";
        brightpay.Benefits = "Health insurance, learning budget";
        brightpay.OfferDeadline = today.AddDays(6);
        orbit.Salary = "$102k";
        orbit.Benefits = "Stock options, 28 days leave";
        orbit.OfferDeadline = today.AddDays(10);

        northwind.Recruiter = new Recruiter { User = user, Company = northwind.Company, Name = "Asha Raman", Email = "asha@northwind.example" };

        northwind.Interviews.Add(new Interview { Round = "Technical round", ScheduledAt = today.AddDays(2).AddHours(10) });
        lumen.Interviews.Add(new Interview { Round = "System design", ScheduledAt = today.AddDays(5).AddHours(14) });
        brightpay.Interviews.Add(new Interview { Round = "Final round", ScheduledAt = today.AddDays(-8), Status = InterviewStatus.Completed });

        northwind.FollowUps.Add(new FollowUp { Note = "Send thank-you note after the technical round", DueDate = today.AddDays(3) });
        fernway.FollowUps.Add(new FollowUp { Note = "Ask for an update on the application", DueDate = today.AddDays(1) });

        return user;

        JobApplication Add(string company, string role, ApplicationStatus status, int daysAgo, WorkMode mode, string? notes)
        {
            var application = new JobApplication
            {
                Company = new Company { User = user, Name = company },
                RoleTitle = role,
                Status = status,
                AppliedDate = today.AddDays(-daysAgo),
                WorkMode = mode,
                Notes = notes
            };
            user.JobApplications.Add(application);
            return application;
        }
    }
}
