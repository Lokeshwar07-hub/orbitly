import argon2 from "argon2";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const invalidCredentials = () => new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");

export class AuthService {
  constructor(private readonly prisma: PrismaClient) {}

  async register(input: RegisterInput) {
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    try {
      return await this.prisma.user.create({
        data: { name: input.name, email: input.email, passwordHash },
        select: { id: true, name: true, email: true, createdAt: true },
      });
    } catch (error) {
      if (
        typeof error === "object" && error !== null &&
        "code" in error && error.code === "P2002"
      ) {
        throw new AppError(409, "EMAIL_ALREADY_EXISTS", "An account with this email already exists.");
      }
      throw error;
    }
  }

  async login(input: LoginInput) {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (!user) throw invalidCredentials();

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) throw invalidCredentials();

    return { id: user.id };
  }

  async currentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        memberships: {
          select: {
            id: true,
            organizationId: true,
            role: true,
            organization: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    return user;
  }

  async updateProfile(userId: string, name: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { name },
      select: { id: true, name: true, email: true, createdAt: true },
    });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, passwordHash: true } });
    if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    if (!(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new AppError(400, "CURRENT_PASSWORD_INVALID", "Current password is incorrect.");
    }
    if (await argon2.verify(user.passwordHash, newPassword)) {
      throw new AppError(400, "PASSWORD_UNCHANGED", "Choose a new password different from your current password.");
    }
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { data: { path: ["userId"], equals: userId } } });
    });
  }
}
