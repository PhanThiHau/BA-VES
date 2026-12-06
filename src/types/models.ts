export type AppRole = "learner" | "instructor" | "admin" | "expert";
export type RouteKey = "landing" | "login" | "register" | "role-selection" | "dashboard" | "applications" | "scenarios" | "scenario-detail" | "cohorts" | "planning" | "simulation" | "simulation-review" | "session-artifacts-review" | "analysis" | "artifacts" | "docs" | "assessment" | "progress" | "simulation-history" | "instructor" | "admin" | "expert" | "payment" | "cart" | "booking";


export interface Stakeholder {
  id: string;
  name: string;
  role: string;
  initials: string;
  color: string;
  status: "available" | "interviewed" | "locked";
  focus: string;
}

export interface ChatMessage {
  id: number;
  sender: "learner" | "agent";
  text: string;
  time: string;
  evidence?: boolean;
  stakeholderId?: string;
  sessionAgentId?: number;
  technique?: string;
}

export interface Requirement {
  id: string;
  title: string;
  type: "Business" | "Stakeholder" | "Solution" | "Transition";
  priority: "Must" | "Should" | "Could";
  status: "Draft" | "Validated" | "Changed";
  source: string;
}
