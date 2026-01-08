import { Effect, Layer, Context } from "effect";
import { UserRepository, UserInsert, User } from "../domain/user";
import { UserAlreadyExists, InvalidCredentials, DatabaseError } from "../domain/errors";
import { sign } from "hono/jwt";

const JWT_SECRET = process.env.JWT_SECRET || "secret";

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
                    const hashedPassword = yield* _(Effect.promise(() => Bun.password.hash(userData.password)));
                    const user = yield* _(userRepo.create({ ...userData, password: hashedPassword }));
                    const token = yield* _(Effect.promise(() => sign(
                        { id: user.id, username: user.username, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 },
                        JWT_SECRET
                    )));
                    return { token, user };
                }),
            signIn: (userData) =>
                Effect.gen(function* (_) {
                    const user = yield* _(userRepo.findByUsername(userData.username));
                    if (!user) {
                        return yield* _(Effect.fail(new InvalidCredentials()));
                    }
                    const isValid = yield* _(Effect.promise(() => Bun.password.verify(userData.password, user.password)));
                    if (!isValid) {
                        return yield* _(Effect.fail(new InvalidCredentials()));
                    }
                    const token = yield* _(Effect.promise(() => sign(
                        { id: user.id, username: user.username, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 },
                        JWT_SECRET
                    )));
                    return { token, user };
                })
        });
    })
);
