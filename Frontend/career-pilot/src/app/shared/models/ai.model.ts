import { ApplicationStatus, WorkMode } from './enums';

export interface ParsedJob {
  roleTitle: string | null;
  company: string | null;
  country: string | null;
  workMode: WorkMode | null;
  salary: string | null;
  benefits: string | null;
  summary: string | null;
}

export interface ResumeMatch {
  score: number;
  summary: string;
  matched: string[];
  missing: string[];
  suggestions: string[];
}

export interface InterviewQuestion {
  question: string;
  hint: string;
}

export interface FollowUpEmail {
  subject: string;
  body: string;
}

export interface AgentMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AgentActionBase {
  applicationId: number;
  roleTitle: string;
  companyName: string;
}

/** A change the agent suggests. It is only saved when the user approves it. */
export type AgentAction =
  | (AgentActionBase & { type: 'CreateFollowUp'; note: string; dueDate: string })
  | (AgentActionBase & { type: 'ChangeStatus'; status: ApplicationStatus });

export interface AgentReply {
  reply: string;
  actions: AgentAction[];
}
