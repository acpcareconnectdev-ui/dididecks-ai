// Chooses which skills each step loads, the way Deck V4's skill resolver did:
// a core set for every company, plus one sector skill when the company's own
// material clearly points at a sector. Each step then gets the chosen skills whose
// `phases` include the step's phase, plus any skills its header names explicitly.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter, SKILLS_DIR } from './prompts.mjs';

export const CORE_SKILLS = [
  'company-understanding', 'market-structure', 'customer-economics',
  'competitor-landscape', 'why-now', 'business-model', 'financial-scenario',
  'investment-memo', 'ic-critique', 'narrative-architecture', 'visual-storytelling',
  'vc-narrative-enrichment', 'vc-evidence-rubric',
];

export const SECTOR_SKILLS = {
  saas: 'saas-economics',
  marketplace: 'marketplace-economics',
  fintech: 'fintech-economics',
  hardware: 'hardware-economics',
  biotech: 'biotech-analysis',
};

const SECTOR_SIGNALS = {
  biotech: ['biotech', 'therapeutic', 'clinical trial', 'drug discovery', 'diagnostic'],
  fintech: ['fintech', 'payments', 'banking', 'lending', 'insurance', 'financial platform'],
  marketplace: ['marketplace', 'buyers and sellers', 'take rate', 'two-sided'],
  hardware: ['hardware', 'device', 'manufacturing', 'bill of materials', 'supply chain'],
  saas: ['software', 'saas', 'subscription', 'workflow', 'crm', 'operating system', 'platform'],
};

/** Which public questions matter most first, by sector (Deck V4's research priorities). */
export const RESEARCH_PRIORITY = {
  general: ['market_context', 'competitor_landscape', 'customer_economics', 'why_now', 'business_model_benchmark', 'regulatory_context', 'acquisition_dynamics', 'comparable_outcomes'],
  saas: ['market_context', 'competitor_landscape', 'customer_economics', 'why_now', 'business_model_benchmark', 'retention', 'sales_motion', 'pricing'],
  marketplace: ['market_context', 'customer_economics', 'acquisition_dynamics', 'competitor_landscape', 'retention', 'margins', 'why_now', 'business_model_benchmark'],
  fintech: ['regulatory_context', 'customer_economics', 'competitor_landscape', 'capital_intensity', 'market_context', 'major_risks', 'margins', 'why_now'],
  hardware: ['capital_intensity', 'margins', 'regulatory_context', 'milestones', 'market_context', 'competitor_landscape', 'scalability', 'why_now'],
  biotech: ['regulatory_context', 'milestones', 'capital_intensity', 'market_context', 'major_risks', 'defensibility', 'comparable_outcomes', 'why_now'],
};

export function loadSkillCatalog() {
  const catalog = {};
  for (const name of readdirSync(SKILLS_DIR)) {
    const file = join(SKILLS_DIR, name, 'SKILL.md');
    if (!existsSync(file)) continue;
    const { meta, body } = parseFrontmatter(readFileSync(file, 'utf8'));
    catalog[name] = { ...meta, name, body, phases: [].concat(meta.phases ?? []) };
  }
  return catalog;
}

/** The sector whose signals appear most often in the text, or "general". Ties go to the later name alphabetically, as in V4. */
export function inferSector(text) {
  const lower = String(text).toLowerCase();
  let best = 'general';
  let bestScore = 0;
  for (const sector of Object.keys(SECTOR_SIGNALS).sort()) {
    const score = SECTOR_SIGNALS[sector].filter((signal) => lower.includes(signal)).length;
    if (score > 0 && score >= bestScore) {
      best = sector;
      bestScore = score;
    }
  }
  return best;
}

export function resolveSkillPlan(companyText) {
  const sector = inferSector(companyText);
  const selected = [...CORE_SKILLS];
  if (SECTOR_SKILLS[sector]) selected.splice(4, 0, SECTOR_SKILLS[sector]);
  return { sector, selected, research_priority: RESEARCH_PRIORITY[sector] ?? RESEARCH_PRIORITY.general };
}

/** Skill names for one step: its explicit skills, then the plan's skills active in its phase. */
export function skillsForStep(step, plan, catalog) {
  const names = [].concat(step.skills ?? []);
  if (step.phase && plan) {
    for (const name of plan.selected) {
      if (catalog[name]?.phases.includes(step.phase) && !names.includes(name)) names.push(name);
    }
  }
  return names;
}
