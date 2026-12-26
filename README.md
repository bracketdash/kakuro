# Kakuro

Kakuro is a crossword made of sums: each run of white squares, across or down, holds different digits from 1 to 9 that add up to the sum on the black square before it.

Play it by hand, get the next step with its reason, or put in a puzzle from somewhere else and see the answer.

1. Go here: https://bracketdash.github.io/kakuro/
2. Pick a size, from 6 × 6 to 12 × 12 (counting the black row and column along the top and left), and there's a puzzle waiting. Tap a white square, then a number; × empties it. With **Notes** on, a number goes in small, for what a square could be. On a keyboard, the arrow keys move, digits fill in and N turns notes on and off. The page says so when you've solved it. Undo takes back a move, *Start over* clears yours, and *New puzzle* brings another, one with exactly one answer.
3. Stuck? *Show one number* gives the next number that can be worked out from what's on the board, and how. If something you put in isn't right, it takes that off first. **Solve** shows the whole answer.
4. **Auto** keeps showing numbers until it's solved. Turn on *Auto goes on to another puzzle* to keep it going, and use the arrow at the top right to speed it up.
5. Turn off *Show hints* to play without any of that. Auto is still there for watching.
6. To copy in a puzzle from a book or a newspaper, pick **Set up**. With *Paint squares* picked, tap squares to switch them between white and black until the board matches your puzzle. Then switch to *Enter sums*, tap a black square that starts a run, and fill in its Across and Down sums. A sum no run that long can make turns red. Then pick **Play** to work it out yourself, or tap **Solve**. If it has more than one answer, it shows one and says so; if it has none, the bar turns red.

What the puzzle gives can't be changed while you play, and what the solver shows is in a different color from what you put in. It's all saved in your browser.

## How it works

Each white square keeps the digits it could still be, and each run the sets of digits that make its sum (for two squares making 3, only 1 and 2). The rules narrow those over and over: a set stays only if it holds every digit already settled in the run and every square can still take one of its digits; squares keep only digits some set has; and a digit every set needs, with one square left that can take it, goes there. When that stalls, an exact check goes through each run square by square, keeping only the digits a square can take in some complete filling of its run. Then the search guesses in the square with the fewest digits left (of those, the one in the tightest runs), and narrows again. Looking for a second answer is how it knows there's more than one.

Real puzzles take milliseconds. A made-up board with long runs and loose sums can have more possibilities than any search could finish, so the solver stops after four seconds and says so rather than freeze the page.

The puzzles (12 of each size, in `puzzles.js`) were made by drawing a symmetric layout, filling it with random digits, and writing in the sums; while that gave more than one answer, a digit where two answers differ was changed and the sums written in again, until only one answer was left.

Showing one step at a time uses plainer rules than the solver, the kind you'd use by hand, and picks the first step they settle. When they settle nothing, it takes the likeliest place to look from the full answer and says that one is harder to see.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the status bar, the help window and the light / dark / system switch. Its utils plugin saves the board with its Undo steps, moves between squares with the arrow keys and picks a random puzzle different from the last. All of it loads from jsDelivr, and the switch for how fast Auto goes comes from [Hatchlings](https://github.com/bracketdash/hatchlings), so the folder is just the page, `app.js` (the page's code), `play.js` (the moves, hints, Undo and saving, the same in all nine of these puzzle pages), `solver.js` (the rules and the solver), `puzzles.js` (the puzzles) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/solver.test.js` checks the digit sets, the rules, sums that can't work, the solver against a plain search on hundreds of small boards (every answer and only those), that each puzzle in `puzzles.js` has exactly one answer, and that the time limit stops a search that can't finish. It also shows every puzzle a step at a time to the end, and checks that a step which gives a reason holds in every answer that fits what's shown, on puzzles with several answers. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
