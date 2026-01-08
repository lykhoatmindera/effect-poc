import { Data } from "effect";

export class EncryptionError extends Data.TaggedError("EncryptionError")<{
    readonly cause: unknown;
}> { }

export class DatabaseError extends Data.TaggedError("DatabaseError")<{
    readonly cause: unknown;
}> { }

export class UserAlreadyExists extends Data.TaggedError("UserAlreadyExists")<{
    readonly username: string;
}> { }

export class InvalidCredentials extends Data.TaggedError("InvalidCredentials") { }

export class UserNotFound extends Data.TaggedError("UserNotFound")<{
    readonly id?: number;
    readonly username?: string;
}> { }

export class NoteNotFound extends Data.TaggedError("NoteNotFound")<{
    readonly id: number;
}> { }

export class RSSFeedNotFound extends Data.TaggedError("RSSFeedNotFound")<{
    readonly id: number;
}> { }

export class ParseError extends Data.TaggedError("ParseError")<{
    readonly cause: unknown;
}> { }

export class Unauthorized extends Data.TaggedError("Unauthorized") { }
