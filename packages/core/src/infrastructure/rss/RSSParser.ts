import Parser from 'rss-parser';
import { Effect, Layer } from 'effect';
import { ParseError } from '../../domain/errors';
import { RSSParser } from '../../domain/rss';

export const RSSParserLive = Layer.succeed(
    RSSParser,
    RSSParser.of({
        parse: (url: string) =>
            Effect.tryPromise({
                try: async () => {
                    const parser = new Parser();
                    const feed = await parser.parseURL(url);

                    return {
                        title: feed.title,
                        description: feed.description,
                        items: feed.items.map(item => ({
                            title: item.title || "No Title",
                            link: item.link || "",
                            description: item.contentSnippet || item.content || "",
                            pubDate: item.pubDate || new Date().toISOString(),
                            source: feed.title || "Unknown Source"
                        }))
                    };
                },
                catch: (error) => new ParseError({ cause: error })
            })
    })
);
