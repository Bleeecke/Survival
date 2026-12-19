import { getBuildDefinition, type BuildDefinition } from './buildDefinitions';
import { getRecipe } from './recipes';
import type { KnowledgeFlag } from './knowledge';
import resources from './json/resources.json';
import type { Recipe } from '../types/crafting';

export type DiscoveryStation = 'workplace' | 'fire';

export interface DiscoveryRule {
  id: string;
  kind: 'build' | 'recipe';
  station?: DiscoveryStation;
  text: string;
}

export interface DiscoveryProgress {
  stations: DiscoveryStation[];
  ideas: { id: string; discoveredAt: number | null }[];
}

export const RESOURCE_NAMES: Readonly<Record<string, string>> = Object.fromEntries(resources.map(r => [r.id, r.name]));
export const CUTTING_TOOLS = ['flint_knife', 'stone_axe', 'improved_axe', 'iron_axe'];

export const DISCOVERY_RULES: readonly DiscoveryRule[] = [
  { id: 'arbeitsplatz', kind: 'build', text: 'Flache Steine als Unterlage, Palmblätter darauf. Hier könnte ich Materialien bearbeiten.' },
  { id: 'palm_shelter', kind: 'build', text: 'Äste als Gestell, Palmblätter darüber. Mit Lianen kann ich alles festbinden.' },
  { id: 'campfire', kind: 'build', text: 'Aus den Steinen kann ich einen Ring für die Glut bauen. Trockene Äste habe ich schon.' },
  { id: 'palm_leaf_to_fiber', kind: 'recipe', station: 'workplace', text: 'Am Arbeitsplatz kann ich die Blätter längs aufreißen und Fasern herausziehen.' },
  { id: 'knap_flint', kind: 'recipe', station: 'workplace', text: 'Mit einem Kiesel kann ich eine scharfe Kante aus dem Feuerstein schlagen.' },
  { id: 'flint_knife', kind: 'recipe', station: 'workplace', text: 'Mit den Fasern kann ich den scharfen Abschlag an einen Ast binden.' },
  { id: 'rope_fiber', kind: 'recipe', station: 'workplace', text: 'Mit einem Schneidwerkzeug kann ich die Fasern zurechtschneiden und mit den Lianen zu einem Seil flechten.' },
  { id: 'harden_stick', kind: 'recipe', station: 'fire', text: 'Über der Glut könnte ich die Äste härten.' },
  { id: 'stone_axe', kind: 'recipe', station: 'workplace', text: 'Mit Seil kann ich einen scharfen Abschlag an einem Griff aus hartem Holz befestigen.' },
];

const rulesById = new Map(DISCOVERY_RULES.map(rule => [rule.id, rule]));
export const getDiscoveryRule = (id: string) => rulesById.get(id);

type Knowledge = Readonly<Partial<Record<KnowledgeFlag, boolean>>>;

export function legacyBuildKnown(def: BuildDefinition, materials: readonly string[], knowledge: Knowledge) {
  return def.requiredKnowledge.every(flag => knowledge[flag]) &&
    (!def.visibleWhenSeen.length || def.visibleWhenSeen.some(id => materials.includes(id)));
}

export function legacyRecipeKnown(recipe: Recipe, materials: readonly string[], knowledge: Knowledge) {
  return (recipe.requiredKnowledge ?? []).every(flag => knowledge[flag]) &&
    recipe.inputs.some(input => materials.includes(input.resourceId));
}

export function isBuildDiscovered(def: BuildDefinition, materials: readonly string[], knowledge: Knowledge, progress: DiscoveryProgress | null) {
  return progress && getDiscoveryRule(def.id)?.kind === 'build'
    ? progress.ideas.some(idea => idea.id === def.id)
    : legacyBuildKnown(def, materials, knowledge);
}

export function getDiscoveryDetails(rule: DiscoveryRule) {
  const build = rule.kind === 'build' ? getBuildDefinition(rule.id) : undefined;
  const recipe = rule.kind === 'recipe' ? getRecipe(rule.id) : undefined;
  const def = build ?? recipe;
  if (!def) return;
  return {
    name: def.name,
    icon: def.icon,
    result: recipe?.outputs[0]?.resourceId ?? rule.id,
    materials: build?.requiredMaterials.map(input => input.item) ?? recipe?.inputs.map(input => input.resourceId) ?? [],
    knowledge: def.requiredKnowledge ?? [],
    needsCuttingTool: recipe?.requiresTool === 'any_knife',
    destination: build ? 'Bauen & Lager' : rule.station === 'fire' ? 'Lagerfeuer' : 'Arbeitsplatz',
  };
}
