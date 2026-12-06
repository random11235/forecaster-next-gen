import { renderAgentSetupsScreen } from '../../../src/app/agentSetupsScreen.js'
import { renderHowItWorksScreen } from '../../../src/app/howItWorksScreen.js'
import { renderInputsScreen } from '../../../src/app/inputsScreen.js'
import { renderMilestoneForecastScreen } from '../../../src/app/milestoneForecastScreen.js'
import { forecastingForTest } from '../../forecast/forecastingForTest.js'
import { entered, forecast } from './milestoneForecastScreenHarness.js'

// The screens whose shared page shell htmlPage.test.ts and htmlPage.feedback.test.ts check, as a handle that costs
// draws them, its sidebar linking Agent setups.

/** The sidebar of a handle that costs. */
const COSTS = { agentSetups: true }

/** Each screen by its name in the sidebar and its path, drawn from a view Seam B gives. */
export const SCREENS = [
  ['Milestone forecast', '/', async () => renderMilestoneForecastScreen(forecast(await (await entered('100', ['4', '8'])).milestoneForecastView()), COSTS)],
  ['Inputs', '/inputs', async () => renderInputsScreen(await (await forecastingForTest()).browserBuild().inputsScreen(), () => 'opening-1', COSTS)],
  ['Agent setups', '/agent-setups', async () => renderAgentSetupsScreen(await (await forecastingForTest({ costing: true })).agentSetupsView())],
  ['How it works', '/how-it-works', async () => renderHowItWorksScreen(await (await forecastingForTest()).howItWorksView(), COSTS)],
] as const
