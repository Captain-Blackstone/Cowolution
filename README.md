# Clay Cow (prototype)

**Rent** is due on the 1st of every calendar month (the month the game starts in is free): 10 coins a month in farm Year 1, then 30% more (rounded up to a whole coin) in each new farm year — 10, 13, 17, 23, 30, 39, 51… (`RENT_MONTHLY`, `RENT_YEARLY_RISE_PCT`, `rentInYear` in `src/config.ts`). It is paid automatically; the news only mentions it when it goes up. If
you can't pay, you have one week (`RENT_GRACE_DAYS` = 7 days) to find the money (it is paid automatically as soon as you can);
after that the farm is lost (game over). The landlord's notice (`src/ui/RentNotice.ts`), a
paper nailed to a wooden board at the bottom of the screen, stays up while the rent is overdue ("RENT OVERDUE" in red, swinging
gently: amount, coins and a live countdown in days and hours; click it for the news panel), and in the week before the 1st if you
can't afford it yet ("RENT DUE SOON", brown, still). The tutorial farm pays no rent.

**The goal — the Golden Cow Championship** (`src/finale.ts`, shown by `src/ui/Showdown.ts`): breed a cow that beats **the Gold Standard**, a cow made up for each try to be about 80% (±4%) of the way from a typical starting cow to the best genes in milk rate, milk fat, size and meat quality, carrying no lethal allele, in **all five** categories (fewer lethal alleles wins and a tie goes to the player, so their cow must carry none either). Entered from Farm news at any time with a chosen cow (the list is alphabetical, so it gives nothing away): 1000 coins, 100 more for every earlier try. The show runs on a sheet in the newspaper's style — both cows at their real sizes walking to and fro and dropping cartons (labelled with their fat) at their milking rates sped up 4×, a bar per category, three judges flipping scorecards, a tally — and ends in *Champion!* (the game is won; keep playing or go to the menu) or the Gold Standard's bow. When no kind of event is left, a **final** championship is held, free, 2 years after the last event or championship and announced a year ahead, with the picked cow (or, if none was picked, the best one) — and it ends the game either way: won, the game is won; lost, the farm is lost (game over). Each Gold Standard gets a stage name drawn from `GOLD_NAMES` (Lady Moo-riel Goldhorn III, Sir Loin of Pasturebury, Moozart…). In dev builds, **G** previews the show without changing the game (each press: a win, a loss, the final lost).

Every so often a **town event** happens and lasts up to a whole farm year (`EVENT_DAYS` in `src/farmEvents.ts`); a contest ends as soon as it is won. Its announcement says the day it ends, and the news reminds you a month before, a week before and on its last day. The first comes 120–240 days into the game (`FIRST_EVENT_DAY`); each next one is announced three months after the last one ended (or was won), won or not; a kind of event that was won never comes back, and one that wasn't can come back once (`MAX_PLAYS`), except the year-long events that can't be won (stricter milk standards, the restaurant, the calf bonus: `ONCE_ONLY`), which come only once (`EVENT_GAP_DAYS`, `EVENT_GAP_EXTRA_DAYS`), so winning quickly brings the next event sooner. Follow it in **Farm news** (the newspaper button in
the top bar; a red dot means news). Ten kinds: the *Miss Moo-niverse Pageant* (five cows of a given coat; the market sells no
animals of that coat while it runs), *The Udderly Fast Cup* (a cow that milks often enough), *The Grand Chonk
Championship* (a big enough animal), *New Milk Standards* (milk no richer than your typical cow's sells for nothing; milk 1% fattier pays +50%), *Le Bœuf Snob* (top meat sells for ×3), the *Baby Boom Bonus*
(coins per live calf, a fee per stillbirth), *The Shaman's Ritual* (deliver milk from cows of one exact coat, e.g. black with white patches, handed over from storage in the news panel: 15 cartons if no cow has that coat, else 15 per cow; pays 5 × the cartons at the best-quality price, 40 coins a carton), *The Travelling Menagerie* (send K animals of K different coats, K rolled above the number of coats the herd has; they leave the farm; pays 40 × K²), *The County Science Fair* (the first correct paper on a position affecting a named trait pays 300 + a year of the current rent), and the *Clean Bull Certificate* (a bull with no lethal allele at all leaves the farm for 500 coins; 100 lab fee per try). Targets are set from your own herd — a little better than
what you have — and contests are entered from the news panel. Every contest pays 500 coins, 100 more with each later event. The first year's event is the coat
pageant (or, if your herd can't breed a coat it lacks, a size or milking contest), so early matings
aren't punished before you know which genes are lethal.

**Saving**: the round save button in the lower-right corner (or Ctrl+S) saves the game in the browser's local storage
(one save; a new save replaces it). The game also **autosaves** every 5 minutes of real play into a
separate slot, each autosave replacing the last (it waits while saving isn't possible: tutorial,
mating, farm lost; a manual save restarts the 5 minutes). With a save, the main menu shows **Continue**,
which shows a button for each save (your save and the autosave, newest first, each with its game
date and when it was saved) and a Back button; the red ✕ beside a save deletes it (after a Delete / Cancel check — it can't be undone). Enter loads the most recent one directly. Below it are **New game** and **Tutorial**. The round house button next to it goes back to the main menu; it saves into the
autosave slot first (if saving isn't possible right now — tutorial, mating — it asks before leaving). Everything is kept: animals (age, hunger, pregnancy, names),
money and the books, market offers and stored products, workers and analyst, the sequencer queue and
results, gene guesses, notes and papers, the breeding history, news, the year's event, fences, hay
and milk cartons on the ground, and the random streams (so the game carries on exactly). Not kept:
view settings (hidden positions, table order), an animal mid-move (it is put back in the pasture),
and no saving during the tutorial or a mating. The format is in `src/save.ts` (`SAVE_VERSION`).

The game opens on a **main menu**: **Start game** (or Enter; **New game** when there is a save) starts a normal farm (no animals yet and 1000 coins: buy your first cows and bulls at the market — three new animals every 3 days). A small **Seed** box in the top-right corner (its **?** explains it) sets up a new farm — which positions control which traits, the yearly events — so the same seed gives the same farm. It suggests a random six-digit seed (🎲 for another; any text works), and the Help window shows the current farm's seed;
**Tutorial** opens a chooser with its three parts; each starts a tutorial farm (two cows and two bulls) and offers the next part at its end, on the same farm:
1. **Genetics** — the help pages as a walk-through: chromosomes and bases, inheritance (recombination, mutation), dominance in the coat genes, patches and white, lethal genes, additive traits, genes plus luck and heritability, and what can be measured. Cards reuse the help pictures, have small **breeding simulators** (press Breed, watch the calves and a running tally: 1 : 1, 3 : 1, 1 in 4 stillborn) and a **quiz question** that must be answered right before Next appears (a wrong answer says why). Time is paused.
2. **The farm** — step by step: collecting and selling milk, the animals for sale, feeding, naming, breeding, the notebook with its breeding history and Finances tab, DNA sequencing and the results table, slaughter and old age, news, rent and yearly events, time controls, the help page, and saving. Each step highlights the button or place to use with a pulsing spotlight and moves on once the player has actually done it.
3. **Making guesses** — a **fixed scenario**: it always plays on the same farm (seed `GUESSING_SEED` = 106 in `src/tutorial/parts.ts`, whatever the menu's seed box says; going on from part 2 reloads into it), so the genetics and the herd are always the same. Worked examples on the **previous owner's herd**: 36 animals in two generations, made with that farm's genetics (`src/tutorial/demoHerd.ts`), all fully sequenced, with their breeding history and stillbirths. The generator checks that each lesson shows in the data (a few red animals; stillbirths from two or more pairs that point to one lethal position and no other; a body-size base with a clear slope in one sex's plot). The player sorts the DNA lab's table by coat, finds the red position from the bases alone and saves the guess; hires the **data analyst** at the boarded-up analyst's office; finds the lethal position in the office's Stillborns table and copies it to Gene guesses; and finds a body-size base in the office's association plots (the only example that uses them) and saves it in the note under the plots (which follows the position scrolled to). Hints appear after half a minute. Time is paused.

Cards can be wide (pictures), have a ‹ Back button to earlier reading cards, and show the part (“Part 2 of 3 · The farm · Step 4 of 24”). The tutorial can be left at any time; at the end of each part the player can go on to the next part, keep the farm, or return to the menu.

Cows wander a pasture and drop cartons of milk now and then. Click a carton to
collect it into storage. Milk is measured by its **fat content**, 1–5% (internally a 0–100 quality score, fat = 0.5 + score / 20, see `milkFat` in `src/products.ts`).

Animals grow old: each one dies of old age at a random age between 567 and 768 days
(`LIFESPAN_DAYS` in `src/config.ts`) — one and a half to two farm years. For its last 90 days it shows a
small hourglass above its head (running out) and its coat greys a little; meat from an animal slaughtered then sells for half price. The tutorial's herd (two cows and two bulls) is 60–450
days old, animals at the market 60–360 days (their card shows the age); clicking an animal shows its age.

Animals get hungry. To feed them, click the **hay button** in the top bar (or press F),
then click in the pasture or corral: each click puts down one portion of **hay** (the only
feed; one portion fills an animal right up) and takes its price straight from your cash: **15 coins** at the start, rising by 1 coin every 12 months (on the 1st of the month, counted from the start of the game; the News tells you).
There is no feed store to stock up. Esc or a right-click stops. Animals more than 30% hungry walk to the nearest food in their area and eat
until full or the food is gone. A hungry animal shows an orange bar; a starving one
a blinking red bar that runs out fast: about 5 minutes of orange (at normal speed, for an average animal), then only
10 seconds of red before it dies (`SATIETY_DRAIN_MS`, `STARVATION_MS`). Starving cows give no milk. Bigger animals get hungry faster.

**Seasons** follow the calendar: spring March–May, summer June–August, autumn September–November,
winter December–February. In the last three weeks before a season the field turns into it day by day —
the grass deepens or dries, wildflowers give way to fallen leaves one by one (autumn has no flowers, and nothing lies on the winter snow; spring flowers return once it has melted), birch leaves go from fresh to deep green
to gold and then fall (bare branches with snow in winter), and the first snow settles like a fine spray — more and bigger dots over a light frost — until the field
is white; in late February it melts in patches. The sequencer izba gets a snow cap on the roof, icicles under
the eaves and snow on its ledges as the snow comes. The corral floor is the same grass as the field (and snows the same way), and the main
menu shows the season of today's date. Colors are in `src/seasons.ts`; the field is painted by
`src/objects/meadow.ts` (tufts, flowers and snow patches keep their places, only colors change). The field, the corral floor and the menu meadow are drawn once per game day into a texture (`BakedLayer`), so the thousands of tufts, flowers and snow dots cost nothing per frame.
The top bar shows the **day and date** (one in-game day every 3⅓ seconds at normal speed, so a year passes in about 20 minutes). The calendar runs `CALENDAR_SPEEDUP` (3) times faster than everything else used to be measured against: lifespans, milking, hunger, pregnancy and growth are timed in game time and last as long as before, and everything counted in days in `src/config.ts` is multiplied by 3 to match. Monthly salaries and yearly rent are a third of what they were, so they cost the same per minute of play. Saves from before this change are converted on load (`fromVersion1` in `src/save.ts`). A new game
starts on **today's real date** (stored with the save; older saves keep 1 April), and Year 2 begins a
year later on the same date — the farm year used for rent and events. The game has no leap years.
Press **⏸** (or Space) to pause: time freezes, and you can only look around (menus, notebook, DNA lab, analyst's office), buy or sell, and build fences — no collecting milk, moving or breeding animals, sequencing, slaughtering or feeding until you resume.

The **Market** button in the top bar shows a tent on the left and your coins on the right; it opens the
market on the Animals tab. The compact **milk and meat** counter before it (milk cartons and cuts of meat side by
side) opens the Sell tab directly.
The **Market** has three tabs: **Sell**; **Animals** (two cows and a bull for sale,
new ones every 9 days — you see their looks, not their genes; right after buying, a name box on
the card lets you name the new animal); **Workers** (hire up to 3
milk collectors who walk the pasture picking up milk cartons; salaries (50 coins a month, +10 with record keeping; the analyst 50 too) are paid on the 1st of
every month, and workers you can't pay leave (the analyst, paid last, goes first); teach one record keeping and they write
down per-cow milk statistics — cartons, average fat, how often she's milked — in the notebook's **Worker's notes** tab).
The notebook's **Stillborns** tab lists every pair that had a calf born dead, with all their
crossings (dead and alive, with mating dates). The **Analyst's office → Stillborns** tab (with a **data analyst** hired) shows them too, with a table that only lines the data up (it draws no conclusions): for each pair, the mother's and the father's bases at every
position, one row above the other (**?** where a parent isn't sequenced; bases colored so matches are easy to spot), and at the bottom, per position, how many
sequenced animals — all born alive — carry each base twice (AA, CC, GG, TT) and how many were sequenced there. Hovering a cell lights up its column.
Clicking a cell picks that position for the pair (again drops it) and offers each base either parent carries
there side by side, each with its own button; **→ Guesses** marks it Calf survival / lethal in Gene guesses.
Picks are saved with the game.

The notebook's **Finances** tab shows coins in and out **per calendar month** (a stacked bar chart — income
above zero, spending below, a dashed line for the net — and a table with income, spending and net;
hover for each source). Every source can be ticked on or off (milk, meat, events, hay, buying
animals, sequencing, workers & analyst, rent, papers, other), with All / None and the last 6, 12 or
24 months. Saves from before monthly books are converted on load (each old week counts in the month it began in).

The notebook's **Farm stats** tab (`HerdStats` in `src/herdStats.ts`, shown by `src/ui/StatsView.ts`) writes the farm down on the 1st of every month: the adult cows' average milk fat and milking interval, the average body size of adult cows and of adult bulls, and the average meat quality of the animals slaughtered during the month. Four small line charts — milk fat, milks every, size (cows solid, bulls dotted, on one chart) and meat quality; the month in progress is the last point, joined by a paler line; hover for a crosshair and the month's value. (The herd counts, calves, cartons and coins are still recorded, just not shown.) When the game ends — lost over the rent, the final championship lost, or the championship won — the end screen has a **Farm statistics** button that shows the same charts with a few totals (`src/ui/StatsWindow.ts`). The statistics are saved; a game saved before they were kept starts them from its current month.

Sell milk and meat in the Market's **Sell** tab — one scrolling grid of everything in storage (mouse wheel or the scrollbar beside it; no pages) — (each item shows its price top left; every milk carton holds 1 L and shows its fat content; meat shows its quality score; both colored green for good, orange for middling, grey for poor). Right-click an item to sell it, or press **Sell all** to sell everything shown (use the Milk / Meat filter to sell just one kind). Sorting: Newest, Animal or Price (milk by fat, meat by its price).
Click **Slaughter** in the top bar (the cursor turns into an axe), then an animal,
to slaughter it for meat (it happens at once; Esc cancels slaughter mode). An adult gives 200–700 kg of meat depending on its body size (bulls are meatier: 700 kg is the biggest possible bull; `meatKgFor` in `src/objects/Animal.ts`). Big animals are also drawn up to 15% bigger than their body size alone (`drawnSize`), so a giant stands out.

The **DNA lab** (below the corral; **L** opens it) reads an animal's genotype: drag the animal
onto the machine, then pick which positions (loci) to read (each position's button shows your Gene guess for it — what it affects, with the bases' effects and your notes on hover — and **Not guessed yet** selects only the positions you have no guess for). Each position costs the whole-genome price divided by the number of
loci (75 / 15 = 5 coins) and takes 2 s; positions already read are free. Further
samples queue. Click the machine for the results (beside each animal's picture: its average milk fat and how often it milks, if a record-keeping worker noted its milk, and its meat quality if it was slaughtered; – where nothing was measured): a table of sequenced animals ×
positions (unread positions show as ·), with chromosome 1 on top and chromosome 2 below in every cell (so linked
bases can be read along each line), each animal's coat and size, sortable by
recent, name, size, coat color, patches, milk fat, milk rate or meat quality (the measured ones best first, animals never measured always last) — or put in your own order by dragging rows by their ⠿ grip ("My order"). **Show: All / Cows / Bulls** picks which animals the table lists, and **Hide dead** leaves out animals that are gone. To rename a living animal, click the ✎ beside its name (it shows when you point at the row) or double-click the name: Enter saves, Esc cancels, and a name another animal has is refused. Click a position or any cell to draft what that position affects and
what each base does there; press **Save to notebook** to make the draft part of your
knowledge (the notebook's Gene guesses tab). In that tab you can also **publish a paper** on one position
(300 coins, `PUBLISH_COST` in `src/publishing.ts`): the referees answer only right or wrong — right
means the position affects what the guess says (or nothing, if it says "Nothing"), and every base
there has the right allele (coat, lethal) or the right direction, + or − (additive traits; a base
within 10% of the spread from the average of the four bases counts as right whatever its mark). A paper can only be sent once every base has a mark — any "?" left and the referees refuse it (no coins taken). Publishing writes the game into both the save and the autosave at once (not in the tutorial), so the answer can't be undone by loading an older save; a notice at the top (`src/ui/Toast.ts`) says so for 3 seconds.

The **Analyst's office** (`src/objects/Office.ts`, window `src/ui/OfficeWindow.ts`; **A** opens it) is a plank lean-to with a shed roof on the right of the DNA lab, with an "Analyst" board and a bar-chart window. Until a **data analyst** is hired its door is boarded up with crossed planks and a small "WANTED" notice, and clicking it offers to hire one (or hire at Market → Workers; 50 coins a month); the analyst then stands by its door. Its window has two tabs — **Stillborns** and **Associations** —. Associations has a position's note docked below (the same drafts as the DNA lab's editor: `GuessDrafts` / `PositionEditor` in `src/ui/PositionEditor.ts`): it follows the position scrolled to the top. Clicking anywhere on the office, its "Analyst" board included, opens it (an invisible box above the DNA lab's, whose clickable area reaches into the lean-to). The **Associations** tab picks a
trait (body size is split into cows and bulls) and lets you scroll through the positions (or jump with the number strip / arrow keys; **Hide** on a position takes it out of the view — a position with a correct published paper starts hidden, as it is solved — and its crossed-out number in the strip or **Show all** brings it back); each position is a row of four scatter plots — one per base — of the trait against the number of copies
(0, 1, 2) each sequenced animal carries, with a least-squares line (slope, r²) and the average per copy number.
Traits come only from what the player can observe: body size, milk rate and milk fat from a
record-keeping worker, meat quality of slaughtered animals.

Click any animal for its card: **Rename** (products show their producer's
name; no two animals, living or gone, may share a name — case ignored — and names like "Cow #12" are kept for unnamed animals), plus whatever you have on record about it — its parents, the milk
collector's records (average fat) and its calves. Click **Notes** in the top bar to open the notebook; its
**Breeding history** tab draws a **family tree** — one row per generation, each pair of
parents joined at a knot with lines to their calves (click an animal or a knot to see the
crossings; clicking an animal also redraws the tree with only its close family — its parents, its calves, and its siblings and half-siblings — a half-sibling hangs from the parent you share, and the other parent of one of its calves is shown faded; a right-click shows everyone again) — with a **List** view of the same crossings, updated as
it happens (no dates),
and its **Gene guesses** tab lets you note, for each of the 15 loci, which trait you think
it affects (or that it does nothing) and what each base (A/C/G/T) there does.

Click **Fence** in the top bar to divide the pasture into sections: drag to build a
straight fence (ends snap to the outer fence and to other fences), click a fence to
remove it, and press Esc, right-click or **Done** when finished (a right-click also cancels a fence you are dragging). Animals don't cross fences (they
only walk to, and eat food they can reach in a straight line); you can still drag an
animal into another section.

Keyboard: **M** market, **L** DNA lab, **A** analyst's office, **X** slaughter axe, **B** draw fences, **N** notebook, **P** farm news, **F** feed (puts down hay), **R** rename the selected animal, **Space**
pause, **+ / −** speed, **Esc** closes the open window (or cancels the current tool).

Use **− / +** at the right of the top bar (or the − / + keys) to slow the game down
(×½) or speed it up (×2, ×4, ×8).

The notebook's **Gene guesses** tab is your current knowledge: for each position, what it
affects and — per base — its effect (black/brown/red, solid/patches, white, normal/lethal,
or +, 0, − for milk, size and meat; ++ and −− from older saves count as + and −).

Every animal has a hidden genotype that sets its coat color, milk rate, milk
quality, body size (looks, meat amount, appetite) and meat quality, and whether
its calves survive. Coat color is Mendelian (a pigment gene black > brown > red,
a spotting gene solid > patches, and a dominant white gene that masks the pigment; coats are
named body color first: black/brown/red with white patches, white with black patches);
the other traits are additive (polygenic) and not fully genetic: each animal also
gets a lasting random environmental effect at birth, which is not inherited
(heritability: milk rate 0.6, milk fat 0.7, body size 0.8, meat quality 0.65,
set in `genetics/traits.ts`; rolling a farm's genetics still measures against the original 0.4 / 0.5 / 0.6 / 0.45 —
`ROLL_HERITABILITY` — so every seed keeps the same genes), so breeding the best-looking animals works less well
than breeding on their genes. At additive loci the best bases are rare among founders, so
animals at the market sit low in each trait's range (milk and meat quality about 10–50, average 30) while
the best possible genotype reaches about 95 (milk every 8 s, size ×1.4); each game rerolls a
trait's effects until its best genotype is at least 4 founder SDs above the founder average. Three
loci each carry a recessive lethal allele (two copies at any of them: stillborn calf), and about 1
market animal in 4 carries each one. Which positions and bases do what is rolled
anew every game. Click **?** in the top bar for an in-game explanation, with a tab per trait group (General, Coat color, Additive traits, Milk, Size & meat, Calf survival, Farm & keys). It is illustrated: chromosome strips that walk through recombination, choosing a chromosome and a new mutation; the eight coats and what each allele pair looks like; Punnett squares for hidden red and for lethal carriers; cows of different sizes; milk rates and fat contents; and charts for additive effects, luck and the quality range.
Drag a cow and a bull into the breeding corral and they mate at once: she becomes pregnant, gives
birth to a calf after 3 minutes (the calf grows up after another 3 minutes), and both go back to the pasture.
Up to 5 cows fit in the corral with one bull — put the cows in first, then the bull, and he mates with all of them
at once. There is no prediction: working out what the calf will be is up to you.
Calves inherit one recombined chromosome from each parent; each site then
mutates with probability 0.05 (to one of the other three bases).

Built with TypeScript + Phaser 3, bundled with Vite.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
```

## Build for the web

```bash
npm run build      # static files in dist/ — upload to any static host
npm run preview    # serve dist/ locally to check it
```

## Layout

- `src/config.ts` – tuning values (cow count, speed, milk interval, price)
- `src/scenes/GameScene.ts` – game rules: produce, collect, sell; draws the field
- `src/scenes/MenuScene.ts` – main menu; `src/ui/Tutorial.ts` – tutorial card, spotlight, quizzes and widgets; `src/tutorial/` – the parts (`parts.ts`), the genetics part (`geneticsPart.ts`), the guessing part (`guessingPart.ts`) and its demo herd (`demoHerd.ts`); the farm part is `GameScene.farmTutorialSteps`
- `src/objects/` – `Animal` (cows, bulls, calves), `FoodPile`, `Fences`, `Corral`, `Sequencer`, `Office`, `Worker`, `MilkBottle`
- `src/palette.ts` – the "spring meadow" colors: a fresh green field with wildflowers in many colors and a few birch trees (`src/objects/Birch.ts`), rust-brown fences, a sandy corral, a dark forest-green top bar and warm white paper; animals and icons are drawn brighter so they stand out. The HTML windows use the same family in `index.html`
- `src/objects/sequencerLooks.ts` – the two sequencer designs: `sequencerRussian` (a simple log izba with wooden plank shutters, a little heart window under the roof, the name board over the window and a price signpost at its lower-left corner; in use) and `sequencerForeign` (the wooden shed, kept for later); `SEQUENCER_STYLE` in `src/config.ts` picks one
- `src/main.ts` – the canvas is drawn at `RENDER_SCALE` (2×) the game size with the cameras zoomed to match, and text at the same or higher resolution, so everything stays sharp when the canvas is stretched to the window
- `src/calendar.ts` – in-game date
- `src/milkRecords.ts` – per-cow milk statistics kept by workers
- `src/guesses.ts` – the player's gene guesses (their current knowledge)
- `src/products.ts` – milk and meat products, quality colors, prices, food types
- `src/ui/` – `Hud` (milk and coin counters), `MarketWindow` (with `AnimalsTab`, `WorkersTab`), `AnimalPopup` (rename / records), `Notebook` (with `FinancesTab`, `StillbornTab`, `StatsView` for Farm stats; the books are in `src/finances.ts`), `SequencingRecords` (the DNA lab window), `OfficeWindow` (the analyst's office: `StillbornTab`, `AssociationView`), `PositionEditor` (shared notes), `SequencingDialog`, `HelpPanel`
- `src/textures.ts` – placeholder art drawn in code (replace with real sprites later)
- `src/genetics/` – engine-independent genetics:
  - `genome.ts` – diploid genotype: 1 chromosome pair × 15 loci, bases A/C/G/T
  - `traits.ts` – heritable traits (add new ones here)
  - `coat.ts` – coat color genes (dominance, masking) and the lethal gene
  - `architecture.ts` – random per-game genotype→phenotype map
  - `inheritance.ts` – recombination and inheritance
  - `rng.ts` – seedable RNG
- `src/debug/` – dev-only tools (not included in production builds)

## Genetics debugging (dev server only)

- Click an animal to see its genotype, which trait each locus affects, its phenotype,
  parents, and pregnancy / growth countdowns.
- Keys 1 / 2 / 3 set game speed to ×1 / ×10 / ×50 (beyond the player's ×8 maximum).
- The console prints the game's seed and the full genetic architecture.
- Add `?seed=<number>` to the URL to suggest that seed on the main menu (to share a farm as a link).

## Art

The painted art lives in `public/art` (loaded by the main menu, `src/art.ts`; listed in `src/artManifest.ts`). Every
picture there is made by the scripts in `mockups/redesign/tools` from the reference pictures in
`mockups/redesign/reference`: `cutout.py` cuts the cows, bulls, cleaver and fence icon out of their backgrounds,
`make_ground.py` makes the four season grounds and the fence pieces, `make_items.py` the birches, haystacks, workers,
icons and buttons, `make_lab.py` draws the DNA lab with the analyst's lean-to (summer; winter is the same drawing with
snow added), and `export_art.py` writes them all into `public/art` at twice their size in the game (drawn at half
size, so they stay sharp on the 2x canvas) and regenerates `src/artManifest.ts`. Calves use the grown-up pictures,
smaller. The seasons cross-fade between the four pictures of the ground, the birches and the lab (`SeasonalImages`,
`seasonWeights`). If the art is missing, the game falls back to the drawn placeholder look. The previous design is kept
in `archive/design-v1` (its source and a playable build).

**Clay look (current).** The art is now in a clay style. The season backdrops (`backdrop-*`: the field with its
fences, birches, corral, haystack, DNA lab and signs already in the picture), the 16 cows and bulls, and the HUD's
clay tiles and item icons come from the reference pictures in `mockups/clay/reference`, cut and placed by the scripts in
`mockups/clay/tools` (`cut_cows_alpha.py` (the transparent cow sheet; `cut_cows.py` was for the older white-backed one), `cut_icons.py`, `make_backdrops.py`, `export_clay.py`, which adds them to
`src/artManifest.ts` on top of the painted set). With a backdrop the game draws only the live parts over it: animals,
workers, the progress note under the lab window and the boarded-up lean-to door. The painted look is archived in
`archive/design-v2-painted`.

The clay field is built from the user's pictures so that everything on it is the same in every season: the ground
is each season picture's pasture (`mockups/clay/tools/make_ground.py`), and the birch, haystack, boards and fence
are cut once from the summer picture (`make_objects.py`). The birches are the user's birch pictures
(`make_birches.py`): the big green tree in spring and summer, small autumn trees that drop their three leaf balls one
by one, then the bare tree, with clay snow in winter (`src/objects/ClayBirch.ts` picks the pictures for the date). The DNA lab is the user's lab picture (`make_lab.py` adds the snow and the
analyst-hired door). The cows and bulls come from one transparent sheet in matching colours (the older sheet needed `match_coats.py`). The top bar, buttons,
date board, menu buttons and window strips are felt like the icon tiles (`make_ui.py`). `export_clay.py` puts it
all into `public/art` and `src/artManifest.ts`.

Both looks are in the game: the main menu's "Design" button (lower left) switches between clay and the earlier painted
design and reloads the page; the choice is remembered in the browser (`cowgame-design`). The painted pictures are in
`public/art-painted` (listed in `src/artManifestPainted.ts`), the clay ones in `public/art`; `currentDesign()` in
`src/art.ts` picks the set, and the few places where the two lay things out differently (the lab and its sign, the
corral's haystack and board, one birch) ask it.

The clay design's white lettering is the user's clay letters and digits (`mockups/clay/reference/letters`, `digits`),
built into a bitmap font by `mockups/clay/tools/make_font.py` (capitals only; small letters show as capitals;
punctuation is made to match until its pictures arrive). `src/ui/clayText.ts` writes canvas text in it, and keeps the
windows' white titles, open tabs and felt buttons in it too. The menu title is one picture made from the letters.


The two signs (corral board, DNA lab price sign) are the user's sign pictures, summer and snow-capped winter, cut by
`mockups/clay/tools/make_signs.py`; the game writes on them in the clay font.

The background (ground, birches, fences, corral board) is exported in quieter colours (`MUTED` in `export_clay.py`) so the
things you click or drag stand out. Cow names, the field notebook and the newspaper are in Patrick Hand (SIL Open Font License,
bundled in public/fonts so it works offline; clay design only).
