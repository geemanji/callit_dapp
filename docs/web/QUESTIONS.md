# Quiz question seed

The initial bank contains 100 original multiple-choice questions across the ten topics in `web/src/lib/api-schemas/game.ts`. Each topic has three easy, four medium and three hard questions. The single-player round function selects an unseen question from `public.questions`. Multiplayer sessions generate their own questions.

## Run the importer

Keep the answer key private. The source file `web/supabase/questions.json.local` is excluded from Git and must be supplied separately on a new machine. It contains a `sources` map of source identifiers to HTTPS URLs and a `questions` array. Each entry contains `topic`, `body`, four distinct `options`, an exact `answer`, `difficulty` and a `source` identifier. The script derives the zero-based answer index.

From `web/`, run the first command to check the local bank. The second command writes to the Supabase project identified by `SUPABASE_PROJECT_ID` and `SUPABASE_URL` using the server-only `SUPABASE_SERVICE_ROLE_KEY`.

```sh
node --import tsx scripts/seed-questions.ts
node --import tsx --env-file=.env.local scripts/seed-questions.ts --apply
```

The importer skips existing question text and verifies stored rows after inserting. It never replaces existing questions or changes completed rounds. Review corrections separately because a player's round can reference the original question.

## Research references

The private bank records the supporting source for each question. These are representative sources by topic.

| Topic | References |
| --- | --- |
| Football | [FIFA World Cup history](https://www.fifa.com/en/articles/world-cup-champions-1930-1978-uruguay-italy-germany-brazil-england-argentina), [IFAB rules](https://theifab.com/laws/latest/the-players/) |
| Basketball | [NBA rules](https://official.nba.com/rule-no-5-scoring-and-timing/), [NBA champions](https://www.nba.com/news/history-nba-champions) |
| Music | [Recording Academy](https://www.grammy.com/awards/66th-annual-grammy-awards-2023/) |
| Movies & TV | [Academy Awards](https://www.oscars.org/oscars/ceremonies/2024), [Netflix Tudum](https://www.netflix.com/tudum/articles/wednesday-nevermore-academy-behind-the-scenes) |
| Science | [NASA](https://science.nasa.gov/solar-system/solar-system-facts/), [Royal Society of Chemistry](https://periodic-table.rsc.org/element/8/oxygen) |
| History | [United Nations](https://www.un.org/en/about-us/history-of-the-un/preparatory-years), [NASA Apollo 11](https://www.nasa.gov/mission/apollo-11/) |
| Geography | [African Union](https://cieffa.au.int/en/member-states), [Kogi State Government](https://kogistate.gov.ng/about-us/) |
| Tech | [CERN](https://home.cern/science/computing/the-birth-of-the-web/), [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML) |
| Crypto | [Bitcoin vocabulary](https://bitcoin.org/en/vocabulary), [Ethereum history](https://ethereum.org/roadmap/merge/) |
| General knowledge | [FIDE](https://www.fide.com/FIDE/handbook/LawsOfChess.pdf), [United Nations](https://www.un.org/en/our-work/official-languages) |
