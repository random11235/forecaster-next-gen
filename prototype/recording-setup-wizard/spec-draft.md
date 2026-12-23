# Recording usage is set up step by step on one page

## Problem Statement

A developer who wants to see how many tokens each ticket really took has to work out the setup alone. Turn on recording sits at the top of the Recording usage page, but what recording keeps, and what it never keeps, is in a closed section further down. Nothing beside the button says it.

Posting usage to tickets is harder to find. The link for making the recording token is two words in a sentence. It opens GitHub's blank form, so the developer has to remember which repo and which permission to choose. Forecaster then saves any token of the right kind without asking GitHub about it, so a mistake shows up later, when a comment fails to post.

With no repo connected, the page sends the developer to the Inputs screen. Connecting there opens the milestone setup steps. There is no way back to recording, and cancelling those steps removes the connection just made.

Nothing tells the developer when they are finished, or what will happen next.

## Solution

The Recording usage page becomes a checklist of three numbered steps. One step is open at a time:

1. **Record on this computer.** What recording keeps and never keeps is beside **Turn on recording**.
2. **Post to your tickets**, optional. A button opens GitHub's token form partly filled in. Forecaster checks the token with GitHub before saving it, or says it couldn't. The developer can skip this step.
3. **See your first session.** The page says what to do next. Once a session is recorded, reloading the page shows it.

A finished step shrinks to one line with a tick and its result. Once every step is finished or skipped, the same page is the status page: whether recording is on, how posting is going and the last session recorded. If something breaks, the step it belongs to opens again and says how to fix it.

## User Stories

### Finding the setup

1. As a developer, I want Agent setups to say that recording is off and what I gain by turning it on, so that I can decide whether to set it up.
2. As a developer, I want one **Set up recording** button there, so that I don't have to look for the page.
3. As a developer with recording on, I want Agent setups to say so and link to the page, so that I can manage it.
4. As a developer whose recording has broken, I want Agent setups to say what is wrong and link to the fix, so that I notice before I lose usage.

### Recording on this computer

5. As a developer, I want to see what recording keeps beside the button that turns it on, so that I know what I am agreeing to.
6. As a developer, I want to see what it never keeps in the same place, so that I don't have to search for the privacy answer.
7. As a developer, I want to be told that this step sends nothing off my computer, so that I can turn it on without asking anyone.
8. As a developer, I want to be told that one hook is added to my Claude Code settings and that they are backed up first, so that I know what changes.
9. As a careful developer, I want to open the exact lines before I turn recording on, so that I can check them.
10. As a developer, I want to know how many past sessions will be recorded and how far back they go, so that the first figures don't surprise me.
11. As a developer, I want one click to turn recording on, so that I don't confirm the same thing twice.
12. As a developer, I want the finished step to say recording is on and how many past sessions it recorded, so that I know it worked.
13. As a developer, I want to stop recording from the same place, so that I can change my mind.

### Posting to tickets

14. As a developer, I want posting marked as optional, so that I don't make a token I don't need.
15. As a developer, I want to be told who can read the comments before I start, so that I can decide whether to share my usage.
16. As a developer, I want a clear button that opens GitHub's token form, so that I don't miss it.
17. As a developer, I want the name, owner, expiry and permission filled in, so that I don't have to work them out.
18. As a developer, I want to be told what I still have to choose on GitHub, so that the token covers only my repo.
19. As a developer, I want to know what else the token can do and where it is kept, so that I can judge the risk.
20. As a developer, I want Forecaster to check the token when I save it, so that I find out about a mistake while GitHub is still open.
21. As a developer whose token was refused, I want to be told why and what to change, so that I can fix it.
22. As a developer who is offline, I want the token saved and to be told it wasn't checked, so that I don't lose a token GitHub shows only once.
23. As a developer, I want usage already recorded to post when I save the token, so that my tickets catch up.
24. As a developer, I want the page to say posting works only after a comment has posted, so that I can trust what it says.
25. As a developer, I want to skip posting and keep recording on this computer, so that I can finish the setup.
26. As a developer who skipped, I want the page to remember that, so that it doesn't ask me each time I open it.
27. As a developer who skipped, I want to set up posting later, so that skipping isn't final.
28. As a developer with several connected repos, I want each repo listed with its own token, so that I can set them up one at a time.
29. As a developer whose team uses Jira, I want to be told that posting to Jira isn't available yet, so that I don't look for it.
30. As a developer with no repo connected, I want to be told where to connect one and that I can stop before the milestone steps, so that I don't set up a forecast I don't need.
31. As a developer who has just connected a repo, I want to be told that Cancel removes the connection, so that posting doesn't stop without my knowing.

### Seeing it work

32. As a developer, I want to be told what to do after the setup, so that I know how a session is recorded.
33. As a developer, I want to know that the branch has to name a ticket, so that my usage lands on the right one.
34. As a developer, I want to see my first session with its ticket and tokens, so that I know recording works.
35. As a developer whose session named no ticket, I want the page to say so, so that I can name one next time.

### Living with it

36. As a developer who has finished the setup, I want the page to be a short status page, so that I can check it at a glance.
37. As a developer whose hook was removed or damaged, I want step 1 to open with the reason and **Put the hook back**, so that I can fix it there.
38. As a developer whose token expired or was refused, I want step 2 to open with the reason and the token field, so that I can replace it.
39. As a developer with usage comments waiting or refused, I want to see them in step 2 with the actions I have today, so that nothing is lost.
40. As a developer who set up recording before this change, I want the steps I've done to show as finished, so that I only see what is left.
41. As a developer, I want the CI step, the Forecaster skill and the command-line recorder still on the page, so that I can use them when I need them.

### Reaching everyone

42. As a keyboard or screen reader user, I want the focus to move to the step that has just opened, so that I know where I am.
43. As a screen reader user, I want each step's number, name and state read out, so that I don't depend on a tick or a colour.
44. As anyone using the page, I want nothing to move when a message appears, so that I don't click the wrong thing.
45. As a developer on a narrow window, I want every step to fit its width, so that nothing is cut off.
46. As a developer without scripts, I want every step to work with links and forms, so that the page never depends on its script.
47. As someone using the browser build, I want to be told that recording needs the app, so that I don't look for a button that can't work.

## Implementation Decisions

### The page

- The page keeps its address. The three steps replace its two sections. There is no separate setup page or wizard dialog.
- Which step is open comes from recording's state. It isn't a saved position:
  - Step 1 is open while recording is off, broken or can't run.
  - Step 2 is open once recording is on, unless posting has been skipped, while either no tracker is connected or a connected repo has no recording token. With only Jira connected, step 2 is one line saying posting to Jira isn't available yet, and step 3 opens.
  - Step 3 is open once step 2 is finished or skipped, until the hook records a session.
- One step is open at a time, with one exception: a step with a problem is always open.
- A step not reached yet shows its number, its name and one line on what it is for.
- A finished step shows a tick and its result in one line. Step 1 also has **Stop recording**, and step 2 has **Replace token**. A skipped step keeps its number, has no tick, and offers **Set up posting**.
- Skipping is remembered on this computer, with recording's other files. Saving a token or choosing **Set up posting** clears it. Stop recording leaves it as it is. A skip covers every connected repo that has no recording token.
- When a step opens, focus moves to it. Each step's number, name and state are in text a screen reader reads.
- Every step works with links and forms alone.
- In the browser build, the page says recording needs the app and shows no button to turn it on.

### Step 1

- The step says what recording keeps and never keeps, that this step sends nothing off the computer, that one hook is added and the settings are backed up first, how many past sessions will be recorded and how far back they go. Finished, it says how many were recorded.
- **Turn on recording** in the step turns it on. There is no second confirmation, because the step already shows what the dialog showed. The exact lines added to the settings are beside the button, closed until opened.
- Only the page's own form turns recording on, as now. Opening an address never does.
- The address that opened the dialog now opens the page with step 1 focused. The Forecaster skill sends developers there, and copies of the skill already saved must keep working.
- The settings are still backed up first, and every other line in them is kept.
- When the hook is broken, the lines to be put back show without a click, as now.

### Step 2

- Before the button, the step says who can read the comments. It also says where the token is kept.
- Each connected repo is listed with its own recording token and state.
- **Create token on GitHub** opens GitHub's form for the recording token, a fine-grained one, in a new tab. The link fills in the name, description, owner, a 90-day expiry and Issues: Read and write. GitHub can't be told which repo to select, so the step says to choose Only select repositories and names the repo.
- **Check and save** keeps today's rules: a fine-grained token only, and never the connection's own. It then makes one read of the connected repo with the token, from the app and never from the hook.
  - GitHub doesn't accept the token: it isn't saved, and the step says why.
  - The token can't see the repo: it isn't saved. The step says to add the repo to the token, and that the organisation may still have to approve the token.
  - GitHub can't be reached, or is limiting requests: it is saved, and the step says it hasn't been checked.
- A read can't show that the token may post. On a public repo it can't show that the repo was selected either. So after a save the step says only that the token is saved. It says posting works once a comment has posted. If the first comment is refused, step 2 opens with GitHub's answer.
- Saving a token posts the usage comments already waiting for that repo, as now.
- The token is never shown back, logged or put in an address.
- Connecting a repo and the milestone setup work as they do now. With no repo connected, these messages are added, where shop-team/shop stands for the connected repo's name:
  - Step 2 says: "Connect your team's GitHub repo first. You do this on Inputs. Once it's connected, come back here. You don't need to choose a milestone." Its button is **Connect a repo on Inputs**, with **Skip: record on this computer only** beside it.
  - The Milestone step on Inputs shows a message when a GitHub repo has just been connected in the setup steps, recording is on and that repo has no recording token. It says: "shop-team/shop is connected. If you only want to record usage, you can stop here." Its link is **Go back to Recording usage**. Leaving this way keeps the connection.
  - While Cancel would remove the connection, the text beside it says: "Cancel also disconnects shop-team/shop." This shows whether or not recording is on.
  - Back on Recording usage, step 2 is open on the token, and names the connected repo.
- Everything Post to your tickets says today about waiting, refused and left-behind comments, and about keychain problems, stays in this step.

### Step 3

- It is finished once the hook has recorded a session. Past sessions recorded when recording was turned on don't count, as they don't show that the hook works.
- While it waits, it says what to do: end a Claude Code session on a branch that names a ticket. A page left open shows the session when it is reloaded.
- Finished, it shows the last session: when, which ticket or none, and its tokens. If anything wasn't recorded, it says so here.

### Below the steps

- During setup there is one closed line, **Other ways to set up**, holding the Forecaster skill, the CI step and the command-line recorder.
- After setup the closed lines are What it keeps, Record CI runs and Other ways to record, which holds the skill and the command-line recorder. What the recording token can do moves into step 2, closed.

### Length and movement

- At 1280×800, the open step and its main button show without scrolling at every stage. The finished page, with nothing wrong, fits one screen whole.
- Space is kept for each message, so nothing moves when one appears.
- At 390 pixels wide, every step fits the width.

### Agent setups

- With recording off, a box says what recording gives you and has **Set up recording**, which opens the page. With recording on, it says so and links to the page, as now. With recording broken, it says what is wrong and links to the fix, as now.

### Prototype

- The layout is layout C of a clickable prototype, which will be kept on its own branch and linked here. This spec wins where the two differ. It differs in three places: there is no Cancel in step 1, as a page has nothing to cancel; the skill and the CI step can be reached during setup; and a repo is connected on Inputs, not by typing its name.

## Testing Decisions

- A good test drives the page as a developer does, by its addresses and forms, and checks what the page then says. It doesn't check which function drew it.
- No new seams. Three existing ones cover the work:
  - **The app's routes**, with recording opened on a real temporary folder: which step is open in each state, turning on, skipping, every broken state, the old dialog address, several repos, Jira, and the page without its script. Prior art: the app's existing Recording usage tests.
  - **The recording seam**, with a stand-in for GitHub: the token check and each answer to it, skipping remembered, and the first session the hook records. Prior art: the tests for saving tokens and posting comments.
  - **The forecast seam**: the setup steps say when Cancel would remove the connection, and leaving them without Cancel keeps it. Prior art: the setup tests.
- Each existing test of a broken state, a waiting comment or a refused comment is kept and changed only where the wording or place changed.
- Each ticket's demo shows its states at 1280×800 and at 390 pixels wide. The page's height, and whether a message moves anything, are measured in a browser and given in the PR.
- One check by hand before release: the pre-filled link on GitHub's real form, and a first comment on a private test repo.

## Out of Scope

- Recording against Jira tickets.
- Connecting a repo by typing its name, with no connection.
- Changing how connecting, Cancel or the milestone setup works. Messages explain them.
- Changes to what is recorded, how it is counted or what a comment holds.
- Setting up the CI step for the developer.
- Windows support, which has its own ticket: #624.
- Showing the first session without a reload.

## Further Notes

- This changes the page built in #489. The design docs for the page, and the security notes on turning recording on, change with it.
- ADR 0014 says what the recording token is used for. The check on saving is a new use, by the app alone, so the ADR needs a sentence for it, agreed by the owner.
