import type { OrganizationRole } from "../../generated/prisma/client.js";

export type OrganizationMembershipContext = {
  id: string;
  userId: string;
  organizationId: string;
  role: OrganizationRole;
  organization: {
    id: string;
    name: string;
  };
};
