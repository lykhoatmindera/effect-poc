import { Effect, Layer, Context, Schema } from "effect";
import { UserRepository, UserInsert, User } from "../domain/user";
import { UserAlreadyExists, InvalidCredentials, DatabaseError } from "../domain/errors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_SECRET = process.env.JWT_SECRET || "secret";
const SALT_ROUNDS = 10;

export class AuthService extends Context.Tag("AuthService")<
    AuthService,
    {
        readonly signUp: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, UserAlreadyExists | DatabaseError>;
        readonly signIn: (user: UserInsert) => Effect.Effect<{ token: string; user: User }, InvalidCredentials | DatabaseError>;
    }
>() { }

export const AuthServiceLive = Layer.effect(
    AuthService,
    Effect.gen(function* (_) {
        const userRepo = yield* _(UserRepository);

        return AuthService.of({
            signUp: (userData) =>
                Effect.gen(function* (_) {
                    const hashedPassword = yield* _(Effect.promise(() => bcrypt.hash(userData.password, SALT_ROUNDS)));
                    const user = yield* _(userRepo.create({ ...userData, password: hashedPassword }));
                    const token = yield* _(Effect.promise(() => new Promise<string>((resolve, reject) => {
                        jwt.sign(
                            { id: user.id, username: user.username },
                            JWT_SECRET,
                            { expiresIn: '24h' },
                            (err, token) => {
                                if (err) reject(err);
                                else resolve(token!);
                            }
                        );
                    })));
                    return { token, user };
                }),
            signIn: (userData) =>
                Effect.gen(function* (_) {
                    const user = yield* _(userRepo.findByUsername(userData.username));
                    if (!user) {
                        return yield* _(Effect.fail(new InvalidCredentials()));
                    }
                    const isValid = yield* _(Effect.promise(() => bcrypt.compare(userData.password, user.password)));
                    if (!isValid) {
                        return yield* _(Effect.fail(new InvalidCredentials()));
                    }
                    const token = yield* _(Effect.promise(() => new Promise<string>((resolve, reject) => {
                        jwt.sign(
                            { id: user.id, username: user.username },
                            JWT_SECRET,
                            { expiresIn: '24h' },
                            (err, token) => {
                                if (err) reject(err);
                                else resolve(token!);
                            }
                        );
                    })));
                    return { token, user };
                })
        });
    })
);
