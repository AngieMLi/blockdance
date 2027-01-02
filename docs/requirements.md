# V1 requirements

V1 is done when a choreographer can block a 20-person routine on a laptop and
see which transitions will fail, without help from me.

## Must have

| ID | Requirement | Done when |
| --- | --- | --- |
| R1 | Reusable roster | I can add, rename and remove dancers, and 25 names can be pasted in at once |
| R2 | Free placement | Dancers drag anywhere on the stage; snapping can be turned on or off |
| R3 | Preset shapes | Line, V, windows and clump each place the whole roster, or one group, in one click |
| R4 | Auto-assign | Every dancer who is on stage gets one spot, and total travel stays low |
| R5 | Locked dancers | A locked dancer keeps their chosen spot when auto-assign runs |
| R6 | Symmetry tools | Selected dancers can be mirrored across centre or spaced evenly |
| R7 | Formation list | Adding a formation copies the current one, inserts it after the current one and opens it. Formations can be renamed, reordered and deleted; the last one cannot be deleted. |
| R8 | Timing | The routine has a BPM; each formation has hold counts and transition counts |
| R9 | Playback | Everyone moves at once, at the speed the counts allow |
| R10 | Collision warning | Pairs that pass closer than a set distance are named and highlighted |
| R11 | Time warning | Dancers who would have to move faster than a set speed are highlighted |
| R12 | Saving | Work survives a refresh, and a routine can be exported and imported as a file |
| R13 | Undo | The last 20 changes can be undone |
| R14 | Groups | One formation can hold several shapes, such as a clump in front and a line behind, and each group moves as a unit |
| R15 | Entrances and exits | A dancer can be offstage in either wing with a saved position, can be tidied in upstage-to-downstage order, and playback shows them walking on or off |
| R16 | Multi-select | Normal click selects one dancer; Shift-click toggles dancers; clicking empty space or pressing Escape clears the temporary selection. Dragging a selected dancer moves the selection together, keeps its shape in a wing when it fits, or queues it when it does not. Onstage drops preserve the shape with every full circle inside the stage. Invalid drops return everyone to their starting placement. |

## Quality targets

- Dragging and playback stay smooth with 40 dancers.
- Auto-assign feels instant with 40 dancers.
- A first-time user can make a formation without a tutorial.
- Editing works on a laptop. Phones only need to display a routine in V1.

## Not in V1

Accounts, music upload, drawn paths, heights, 3D, live collaboration and curved
stages.

## Starting values

These are guesses to test with the team, so keep them easy to change.

| Setting | Starting guess |
| --- | --- |
| Collision distance | 2 feet, centre to centre |
| Maximum speed | 6 feet per second |
| Default stage | 40 x 30 feet |

## Data model

- **Routine:** name, BPM, stage width and depth, list of dancers, ordered list of formations
- **Dancer:** id, name, colour
- **Formation:** id, name, hold counts, transition counts to the next formation, a placement for each dancer, a list of groups, and which dancers are locked
- **Placement:** either on stage with a position, or offstage with a stage-left or stage-right side and a position in feet
- **Group:** id, name, shape, and which dancers are in it. Groups help with editing; each dancer's own placement is always the real answer.
- **Position:** x and y in feet, where (0, 0) is centre stage. Mirroring flips the sign of x.

## Algorithms

- **Auto-assign:** the cost of each dancer and spot pair is the squared distance between them. The Hungarian algorithm finds the one-to-one match with the lowest total. Locked dancers and their spots are removed first. It works across all groups by default, or on one group.
- **Collision check:** dancers move in straight lines at steady speed, so calculate each pair's closest moment directly instead of checking every frame.
- **Entrances and exits:** someone entering is matched from the stage-left or stage-right wing they wait in. Ignore collisions while a dancer is offstage.
- **Wing tidy:** place dancers in their current upstage-to-downstage order using the queue layout. Individual wing positions stay fixed until moved or tidied.
- **Transition time in seconds:** counts x 60 / BPM

## V1 chunks

| # | Build | Done when |
| --- | --- | --- |
| 0 | Project setup, one test, automatic checks, live link | A change pushed to GitHub is tested and appears on the live site |
| 1 | Data model, stage, dragging and offstage areas | 20 dots drag freely, and can be dragged offstage and back |
| 2 | Roster, formation list, saving, undo | A three-formation routine survives a refresh |
| 3 | Groups, presets, mirror, even spacing | 20 dancers form any preset in one click, or split into a front clump and a back line |
| 4 | Auto-assign and locks | Tests pass, including locked dancers and dancers entering from offstage. Tidy should order a wing by the next formation, or by the previous one if dancers don't come back on. |
| 5 | BPM, counts and playback | Transitions last exactly as long as the counts say, including entrances and exits |
| 6 | Collision and time warnings | Known crash and near-miss tests pass |
| 7 | Team trial and fixes | Three people block a real formation while I watch |
