import { Effect, Layer, Context } from "effect";
import { UserRepository, UserInsert, User } from "../domain/user.js";
import { UserAlreadyExists, InvalidCredentials, DatabaseError } from "../domain/errors.js";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_SECRET = process.env.JWT_SECRET || "secret";
const SALT_ROUNDS = 10;

// --- Service Interface ---

export class AuthService extends Context.Tag("@notes-app/AuthService")<
    AuthService,
    {
        readonly signUp: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, UserAlreadyExists | DatabaseError>;
        readonly signIn: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, InvalidCredentials | DatabaseError>;
    }
>() {}

// --- Service Implementation ---

export const AuthServiceLive = Layer.effect(
    AuthService,
    Effect.gen(function* () {
        const userRepo = yield* UserRepository;

        const generateToken = (user: User): Effect.Effect<string> =>
            Effect.promise(() =>
                new Promise<string>((resolve, reject) => {
                    jwt.sign(
                        { id: user.id, username: user.username },
                        JWT_SECRET,
                        { expiresIn: "24h" },
                        (err, token) => {
                            if (err) reject(err);
                            else resolve(token!);
                        }
                    );
                })
            );

        return {
            signUp: (userData) =>
                Effect.gen(function* () {
                    const hashedPassword = yield* Effect.promise(() =>
                        bcrypt.hash(userData.password, SALT_ROUNDS)
                    );
                    const user = yield* userRepo.create({
                        ...userData,
                        password: hashedPassword,
                    });
                    const token = yield* generateToken(user);
                    return { token, user };
                }),

            signIn: (userData) =>
                Effect.gen(function* () {
                    const user = yield* userRepo.findByUsername(userData.username);
                    if (!user) {
                        return yield* Effect.fail(new InvalidCredentials());
                    }
                    const isValid = yield* Effect.promise(() =>
                        bcrypt.compare(userData.password, user.password)
                    );
                    if (!isValid) {
                        return yield* Effect.fail(new InvalidCredentials());
                    }
                    const token = yield* generateToken(user);
                    return { token, user };
                }),
        };
    })
);
