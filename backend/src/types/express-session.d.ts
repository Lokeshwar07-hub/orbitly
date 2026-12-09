import "express-session";
import type { OrganizationMembershipContext } from "../modules/organizations/organization.types.js";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
  }
}

declare global {
  namespace Express {
    interface Locals {
      organizationMembership?: OrganizationMembershipContext;
    }
  }
}
