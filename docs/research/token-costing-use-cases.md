# What an app that costs AI agents' tokens is for: the top five use cases

Research date: 2026-12-22. Scope: who needs coding agents' token usage turned into money, what they decide with it, and how well Forecaster's cost side ([`cost.md`](../design/cost.md)) serves them. It starts from an Anthropic webinar and tests it against research papers, FinOps bodies and market surveys. It builds on [agent-cost-tools.md](agent-cost-tools.md), which surveys the tools, and doesn't repeat it.

**What was seen of the webinar.** The whole transcript, about 58 minutes, which the public page serves in its HTML with no sign-in or form [1]. It is machine-made, so quotes may carry its errors. The video was not watched and the slides were not seen. Anthropic sells the tokens in question.

Citation convention: bracketed numbers refer to **Sources**. Each claim is tagged:

- **[R]** read at the source. For papers, that means the abstract and the parts relevant here, not every page.
- **[S]** from a search summary or a secondary source: treat it as **unverified**.
- **[O]** observed in this repo.

Parts marked **Synthesis** are my reasoning, not a source's claim.

---

## The top five

**Synthesis.** The order weighs three things: evidence that the problem is real, whether token cost can answer it soundly, and how much Forecaster adds that others don't. It is not an order of demand alone: by stated demand, use case 5 comes first. **No source found asks engineering managers (EMs) whether they want cost per milestone**, so demand for use case 1 is inferred.

| #   | Use case                                               | Who has it                         | Evidence of the need  | Can token cost answer it?         | Forecaster today                         |
| --- | ------------------------------------------------------ | ---------------------------------- | --------------------- | --------------------------------- | ---------------------------------------- |
| 1   | Forecast what the remaining work will cost, as a range | EM, and whoever approves the money | Medium, indirect      | Yes, as a range                   | **Strong**: built, no rival found        |
| 2   | Know what finished work cost, dead ends included       | EM, tech lead                      | Medium to strong      | Yes, if usage is tied to the work | **Partial**: per ticket, recorded by hand |
| 3   | Choose the agent setup that costs less in total        | Tech lead, EM                      | Strong on the problem | Only beside a quality measure     | **Partial**: cost yes, quality no        |
| 4   | See early that spend is heading past what was agreed   | EM, finance                        | Medium to strong      | Yes                               | **Partial**: the numbers, no target      |
| 5   | Show what the spend bought                             | EM, answering to leadership        | **Strongest**         | Only half: cost, not value        | **Weak**: cost beside date and tickets   |

### 1. Forecast what the remaining work will cost

- **Decision:** approve the milestone, cut its scope, or ask for more money before it runs out.
- **Data needed:** tickets left, usage per ticket as a range, prices, start and finish dates.
- **For:** the median US enterprise planned to spend 1.8x last year's level on AI and spent 2.2x [9, R]. Costing before deployment is the second most requested tool feature among FinOps practitioners [10, R]. They mean cloud architecture, not milestones.
- **Why a range:** even perfect knowledge of a task's expected cost misses a single run by 22–26%, and the authors conclude that estimates "should be ranges" [2, R]. FinOps guidance says to expect higher forecast variance than for cloud [11, R].
- **Against:** the variance evidence comes from benchmark tasks, 91% of them rated under an hour's work [2, R]. The webinar never mentions forecasting remaining cost [1, R].
- **Forecaster:** draws cost in the same trials as the date and reads both at the same confidence. Nothing found in [agent-cost-tools.md](agent-cost-tools.md#summary) forecasts remaining cost.

### 2. Know what finished work cost, dead ends included

- **Decision:** is this kind of work worth giving to agents, and what should the next estimate assume?
- **Data needed:** usage tied to a ticket at the time of the work, including retries and abandoned attempts.
- **For:** the webinar divides "overall team spend" by merged pull requests (PRs), counting "retries and abandoned work" [1, R]. The FinOps Foundation agrees: "Failed and discarded runs are still cost" [11, R]. The JetBrains and Carnegie Mellon study recommends recording "which issue or task each session served" [4, R].
- **Against:** the ratio is easy to get wrong. One production pipeline cost $12.30–13.13 per merged agent PR by plain division, and $7.54–9.18 once reviews of human work were taken out [5, R].
- **Forecaster:** prices finished tickets from their usage records. Recording is a script the developer sets up; one-click recording is [#489](https://github.com/random11235/forecaster-next-gen/issues/489), still open. A ticket closed without being built counts as finished, so abandoned work isn't shown apart [O].

### 3. Choose the agent setup that costs less in total

- **Decision:** which harness, model and effort to use for the work that's left.
- **Data needed:** usage per ticket for each setup on comparable tickets, prices, and a measure of whether the work was good.
- **For:** list price misleads. In 32% of model pairs the model with the lower list price cost more in total [3, R]. Similarly accurate models differ up to threefold in tokens, and the harness alone changes them several-fold [2, R].
- **Against:** both are preprints on benchmarks. A cheaper setup "can also affect quality" [1, R], and cost alone can't show that.
- **Forecaster:** compares each setup with the costed setup on the same trials, from typed or measured usage. It has no quality measure, so it can say "cheaper", never "better value".

### 4. See early that spend is heading past what was agreed

- **Decision:** raise the limit, change setup, cut scope, or find out what went wrong.
- **Data needed:** spent so far, the forecast of the rest, and an agreed amount.
- **For:** the overruns in use case 1. The webinar reports customers saying "We don't have unlimited tokens" [1, R]. FinOps guidance is 30–60 days of measurement, then a budget at 110–120% of that baseline with alerts at 80% and 100% [11, R].
- **Against:** an Australian survey reports that most leaders it interviewed think token budgets "the wrong management lever" [12, R].
- **Forecaster:** has spent so far and the forecast, but nowhere to enter an agreed amount, and no alert [O]. Hard limits belong to the vendor: Claude already sets them by organisation, team and person [7, R].

### 5. Show what the spend bought

- **Decision:** keep paying, expand or stop.
- **Data needed:** cost, what was delivered, its quality, and what would have happened without agents.
- **For:** 43% in the State of Tokenomics survey named proving value or ROI the most common challenge [11, R, quoting the survey]. Value is also among the top three AI challenges in State of FinOps [10, R].
- **Against:** no sound measure exists. See [Value and ROI](#value-and-roi).
- **Forecaster:** can say "these tickets, by this date, for about this much". It should not turn that into a return.

### Where demand and coverage meet

**Synthesis:** the positions are my ratings from the table, not measurements.

```mermaid
quadrantChart
    title Need against coverage (my ratings)
    x-axis Weak coverage --> Strong coverage
    y-axis Weaker evidence --> Stronger evidence
    quadrant-1 Keep and prove
    quadrant-2 Gap
    quadrant-3 Leave
    quadrant-4 Built ahead of evidence
    1 Forecast remaining: [0.82, 0.56]
    2 Cost of finished work: [0.58, 0.68]
    3 Choose a setup: [0.55, 0.80]
    4 Early warning: [0.30, 0.68]
    5 What it bought: [0.15, 0.92]
```

**What follows for Forecaster (Synthesis):**

1. Use case 1 is the distinctive one, and the least proven as a demand. Ask EMs before building further on it.
2. Use case 2 feeds 1, 3 and 4 with measured usage, so easier recording ([#489](https://github.com/random11235/forecaster-next-gen/issues/489)) helps four of the five.
3. The smallest gap is in use case 4: an agreed amount to compare with spent so far plus the forecast.

### Also considered

- **Split the bill between teams or cost centres.** Real demand: it is a top-three AI challenge [10, R]. It missed because billing data owns it. Claude Enterprise already reports spend by cost code, though not by ticket [8, R].
- **Choose between metered and subscription.** Forecaster does this for a milestone. It missed because no evidence of demand from EMs was found, and tools already do it for one developer ([agent-cost-tools.md](agent-cost-tools.md#summary)).
- **Find the most expensive skill or prompt.** The webinar recommends it [1, R]. It missed because it needs telemetry from inside sessions, and Claude Code already exports cost by model, effort and skill [6, R].

---

## What the webinar says about cost

All [1, R]. Speakers: Louis Claxton and Bernard Park, Anthropic; recording uploaded 17 December 2026.

| Who it concerns (my reading)               | Problem or advice                                                                                               | Evidence given                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Companies adopting | A "limited token budget": they can't "use agents everywhere"                                                    | Reported from customers, no numbers    |
| Pilot team         | Limits on spending, but looser than other teams'. Set a dated target in advance                                 | Illustrative example                   |
| Team lead          | Measure cost per merged PR, not per token                                                                       | None                                   |
| Team lead          | Raise a team's limit if cost per merged PR is steady and reverts are flat; if unmerged PRs grow, find out why   | None                                   |
| Developer          | State a clear goal, manage context, match the model to the task by testing                                      | Two contrasting prompts, no measurement |
| One customer       | A code review agent fell from $2.43 to $0.77 a task                                                             | One unnamed case, no quality figure    |
| Product owner      | Choosing what not to build saves cost; abandoned PRs show "who's actually using Claude appropriately"           | None                                   |

It does not cover forecasting the cost of remaining work, subscription against metered billing, contracted prices, or putting a money value on what PRs deliver.

---

## Where better sources qualify it

### Cost per merged PR

The webinar's main metric is sound as accounting and weak as a measure of efficiency.

- **The strongest evidence against it is field data** from 404 JetBrains engineers over five weeks [4, R]. Dividing spend by output "does not show the return on the spend, or how efficiently engineers use the agent". The ratio falls simply because a week has more commits, and it moves when the model changes. Among weeks with similar commit counts, the 90th percentile of spend was 39 to 240 times the 10th. The study measured commits, not merged PRs, at one company that sells developer tools.
- **Jellyfish shows the same spread**: $0.28 per merged PR in the lowest-spending tier against $89.32 in the highest, for 12,000 developers at 200 companies [13, R]. Jellyfish sells this measurement, and its own totals give about $79, not $89.32.
- **Anthropic's companion post is more careful than the talk**: PRs give a "directional sense of productivity, but they are imperfect" [14, R].

**Synthesis:** cost per ticket shares the flaw. It is fit for estimating the next milestone, not for ranking people or teams.

### Judging people by spend or abandoned PRs

The same study says companies "should not evaluate engineers' output or impact by their spend" [4, R]. It didn't test abandoned PRs, but found agents widely used for work that ends in no commit, such as analysis and planning. Nothing found supports abandoned PRs as a sign of poor use.

### Spending limits

- In 5,835 runs, an enforced cap cut tokens per solved task about twelvefold but solved 20 points fewer tasks. Telling the agent its budget didn't help [15, R]. This was small open models on short repairs, so it may not carry over.
- The JetBrains study reaches a similar view from field data: a cap cuts useful spend along with the rest [4, R].
- Warning before a run starts avoided about 31% of execution cost in a benchmark [2, R].

**Synthesis:** forecasting and warning have better support than hard caps.

### "Set a clear goal"

Partly supported. A bare user story used 29.7% more tokens than a full specification (interval 5.1% to 58.7%), with no clear change in success and no less variation between runs [16, R]. That is one model and five tasks, and it didn't test Claude Code's `/goal`.

### What telemetry stores

The webinar says telemetry stores the cost, model, effort and transcript. Anthropic's docs say prompt and response text is off by default, and that the cost is an estimate [6, R].

### Value and ROI

- METR's 2025 trial found experienced developers 19% slower with AI. In its later data the original developers took 18% less time (interval −38% to +9%) and new recruits 4% less (−15% to +9%). METR calls the later data an unreliable signal, likely to understate the speedup [17, R].
- A peer-reviewed study of open-source projects adopting Cursor found a large but passing rise in velocity, and a lasting rise in complexity and static analysis warnings [18, R].
- The JetBrains authors "know of no validated measures of value" for the wider development process [4, R].

### What the cost leaves out

In the production pipeline, writing the code was 31.0% of the agent bill, and automated review cost 0.94 to 1.6 times as much as writing it [5, R]. **Synthesis:** usage per ticket should include agents' review runs, or cost will read low. People's review time is outside Forecaster's cost by design, and the webinar's formula omits it too.

---

## Market information

**Read this as weak evidence.** Most publishers sell to this market or invest in it. Their figures differ in date and scope, so they are shown as a range, never averaged. No market size for token-costing tools was found.

### Size and growth

| Figure                                                                        | Publisher and date    | Method                                                                                                    | Interest                                   |
| ----------------------------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| AI coding: **$34.0B** a year. All enterprise AI deployment: $176.8B, up 5.4x [9, R] | Menlo Ventures, Nov 2026 | Own model, informed by nearly 400 US decision-makers, filings and third-party reports; annualised run rate | High: invests in Anthropic                 |
| Enterprise AI coding agents: **$9.8–11.0B** a year [19, S]                      | Gartner, Apr 2026     | Not seen                                                                                                  | Sells research                             |

So AI coding spend is put at roughly **$10B to $34B** a year. The gap partly reflects five months of growth and different definitions; how much is unknown.

### Planned against actual spend

```mermaid
xychart-beta
    title "2026 enterprise AI spend as a multiple of 2025 (Menlo Ventures)"
    x-axis ["Median, planned", "Median, reported", "Average, planned", "Average, reported"]
    y-axis "Multiple of 2025 spend" 0 --> 5
    bar [1.8, 2.2, 1.9, 4.7]
```

Source: [9, R]. This is all AI spend, self-reported. Menlo's "2.5x what they budgeted" is the average, pulled up by a few heavy spenders. The median overshoot is about 1.2x (2.2 ÷ 1.8, my arithmetic).

### Spend per developer

- Anthropic: about $13 per developer per active day and $150–250 a month across enterprise deployments, under $30 a day for 90% of users [7, R].
- Lookahead (272 responses, Australian recruiter's network): the commonest budget is AUD 150–500 per engineer a month, at 31%. 8% have none set, 14% are uncapped but measured, and 14% don't know [12, R].
- Gartner: about 23% of technology leaders spend $200–500 per developer a month on tokens, and about 6% over $2,000 [20, S].

### Who tracks it

- 98% of FinOps respondents manage AI spend, up from 63% in 2025 and 31% in 2024 (N=693) [10, R]. They are cost practitioners, so this isn't a rate for all companies.
- How many organisations track cost per ticket or per milestone: **not found**.

### Who sells to the need, and at what price

[agent-cost-tools.md](agent-cost-tools.md) covers the tools. Prices are from the vendors' own pages on the research date.

| Vendor    | Price                                                                                     | What it covers                                     |
| --------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Swarmia   | **$5** per developer a month for AI adoption and cost alone; $45 for Standard, billed annually [21, R] | AI tool spend against adoption and productivity, by team |
| LinearB   | $29 or $59 per user a month, billed annually [22, R]                                        | Pricing page doesn't mention tracking token spend  |
| LangWatch | Free tier, then €29 per core seat a month plus events [23, R]                               | LLM usage and cost                                 |
| Jellyfish, DX | Not found on their own pages; not looked for beyond a search                          | AI spend by team or initiative [S]                 |
| ccusage, codeburn | Free, open source                                                                 | One developer's logs                               |

**Synthesis:** Swarmia's $5 plan is the clearest price for AI cost tracking alone, and free tools sit beneath it. Recording by itself has little pricing power.

### Per use case

| Use case                    | Market evidence                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 1. Forecast remaining cost  | Overruns [9, R]. Gartner predicts 80% of enterprises will face significant ones by 2027 [24, S]. Sellers: not found |
| 2. Cost of finished work    | Commercial tools stop at PRs, teams or initiatives [S]. Buyers of cost per ticket: not found                 |
| 3. Choose a setup           | 86% in State of Tokenomics evaluate or use a model router [11, R, quoting the survey]                          |
| 4. Early warning            | 8% of Lookahead's respondents have no budget set and 14% don't know theirs [12, R]                           |
| 5. What it bought           | 43% name proving value or ROI the most common challenge [11, R]. Swarmia sells into it                       |

---

## Use cases Forecaster should not take on

**Synthesis**, from the evidence above.

1. **Return on investment in money.** No validated measure exists, so a figure would claim more than the data can bear.
2. **Scoring developers or teams by cost.** The best field study advises against it, and it would discourage recording usage, which the cost forecast depends on.
3. **Enforcing limits.** Vendors own the switch, and caps cost finished work.
4. **Live usage dashboards.** The space is crowded and includes free tools.
5. **Tuning prompts, skills and caching.** It needs session content that Forecaster doesn't hold, and Claude Code already breaks cost down this way.
6. **Company-wide splitting of the bill.** It needs invoices and an organisation structure. Forecaster knows milestones and tickets.

---

## What could not be verified

- Gartner's pages refused automated reading, so every Gartner figure is [S].
- State of Tokenomics was read only as quoted by the FinOps Foundation. A search summary gives 472 respondents, and one reader reports inconsistencies in the report [S].
- Every paper here but [18] is a preprint, with no peer review stated.
- Most cost variance evidence is from benchmarks. How far a real team's cost per ticket varies was not found.

---

## Sources

Read on 2026-12-22 unless tagged [S] above.

**Anthropic**

1. From Claude Code to an AI-native SDLC (webinar transcript). https://anthropic.ondemand.goldcast.io/on-demand/cdfd8b41-c113-4737-8619-7228f0df9b3f

**Papers**

2. Bai, Huang, Zeng, Wang, Sun, Chang, Mihalcea, Brynjolfsson, Pentland, Pei. How Do AI Agents Spend Your Money? arXiv, v4, 10 December 2026. Preprint. https://arxiv.org/abs/2604.22750
3. Chen, Zhang, He, Stoica, Zaharia, Zou (Stanford, UC Berkeley, CMU, Microsoft Research). The Price Reversal Phenomenon. arXiv, v2, 28 May 2026. Preprint; affiliations include Microsoft, which sells models. https://arxiv.org/abs/2603.23971
4. Agarwal, Lvova, Sergeyuk, Serova, Bryksin, Zimmermann, Vasilescu (Carnegie Mellon, JetBrains, UC Irvine). The AI Era's Lines of Code? arXiv, v1, 10 November 2026. Preprint; four authors work at JetBrains, which supplied the data. https://arxiv.org/abs/2611.13396
5. Chumchal, Koněrza, Kočí (Technical University of Liberec). Measuring an Autonomous Issue-to-Merge Pipeline in Production. arXiv, v1, 1 December 2026. Preprint; one repository, authors' own pipeline. https://arxiv.org/abs/2612.01448

**Anthropic docs**

6. Claude Code: monitoring. https://code.claude.com/docs/en/monitoring-usage
7. Claude Code: manage costs. https://code.claude.com/docs/en/costs
8. Track spend by cost code with project tags. https://support.claude.com/en/articles/18251257-track-spend-by-cost-code-with-project-tags

**Surveys, industry bodies and further sources**

9. Menlo Ventures. 2026: The State of Enterprise AI. November 2026; survey by Morning Consult, 8–26 September 2026. https://menlovc.com/wp-content/uploads/2026/11/menlo_ventures_enterprise_ai_report-2026-110326.pdf
10. FinOps Foundation. State of FinOps 2026 (1,192 respondents; nonprofit with vendor members). https://data.finops.org/
11. FinOps Foundation. Managing AI Token Costs from Direct Model Provider APIs. Updated 28 October 2026. https://www.finops.org/insights/token-economics/
12. Lookahead. The State of AI & Engineering 2026 (272 responses, 22 interviews, through its own network). https://lookahead.com.au/reports/ai-engineering-2026/lookahead-state-of-ai-engineering-2026.pdf
13. Jellyfish. Is "tokenmaxxing" cost effective? 15 April 2026. https://jellyfish.co/blog/is-tokenmaxxing-cost-effective-new-data-from-jellyfish-explains/
14. Claxton, Krishna, Park (Anthropic). The path to an AI-native SDLC. 17 December 2026. https://claude.com/blog/the-path-to-an-ai-native-sdlc-where-and-how-to-start
15. Nabi et al. (Louisiana Tech). Does Your Agent Need to Know Its Budget? arXiv, 2026. Preprint. https://arxiv.org/abs/2611.21614
16. Smékal (Stanford). Can your AI agent be cheaper? arXiv, 26 August 2026. Preprint. https://arxiv.org/abs/2608.25399
17. METR. Uplift update. 24 February 2026. Not peer reviewed. https://metr.org/blog/2026-02-24-uplift-update/
18. He, Miller, Agarwal, Kästner, Vasilescu (Carnegie Mellon). Speed at the Cost of Quality. MSR 2026, peer reviewed. https://arxiv.org/abs/2511.04427
19. Gartner. Enterprise AI coding agent market. https://www.gartner.com/en/articles/enterprise-ai-coding-agent-market
20. Gartner press release. 24 June 2026. https://gartner.com/en/newsroom/press-releases/2026-06-24-gartner-predicts-ai-coding-costs-will-surpass-average-developer-salary-by-2028-as-token-consumption-surges
21. Swarmia pricing. https://www.swarmia.com/pricing/
22. LinearB pricing. https://linearb.io/pricing
23. LangWatch pricing. https://langwatch.ai/pricing
24. Gartner. Hidden costs of AI coding. 2 December 2026. https://www.gartner.com/en/articles/hidden-costs-ai-coding-roi
