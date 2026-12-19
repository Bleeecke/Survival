import { getBuildDefinition } from '../../data/buildDefinitions';
import { CUTTING_TOOLS, DISCOVERY_RULES, getDiscoveryDetails, legacyBuildKnown, legacyRecipeKnown,
  type DiscoveryProgress, type DiscoveryStation } from '../../data/discoveries';
import { getRecipe } from '../../data/recipes';
import { useJournalStore } from '../../store/journalStore';
import { useNotificationStore } from '../../store/notificationStore';
import { usePlayerStore } from '../../store/playerStore';
import { useWorldStore } from '../../store/worldStore';

const STARTER_IDEAS = DISCOVERY_RULES.flatMap(rule => {
  const details = getDiscoveryDetails(rule);
  return details ? [{ rule, details }] : [];
});

function syncDiscoveries() {
  const world = useWorldStore.getState().world;
  if (!world) return;
  const { knownMaterials, knowledge, craftCounts } = usePlayerStore.getState();
  const saved = useJournalStore.getState().discoveryProgress;
  const stations = new Set<DiscoveryStation>(saved?.stations);
  if (!stations.has('workplace') && (craftCounts['build:arbeitsplatz'] || world.structures.some(s => s.type === 'arbeitsplatz'))) {
    stations.add('workplace');
  }
  if (!stations.has('fire') && world.structures.some(s => ['campfire', 'granite_campfire'].includes(s.type) && (s.fuel ?? 0) > 0)) {
    stations.add('fire');
  }

  const ideas: DiscoveryProgress['ideas'] = [...(saved?.ideas ?? [])];
  const knownIds = new Set(ideas.map(idea => idea.id));
  const materials = new Set(knownMaterials);
  const newIds: string[] = [];
  const now = Date.now();

  for (const { rule, details } of STARTER_IDEAS) {
    if (knownIds.has(rule.id)) continue;
    if (!saved) {
      const build = rule.kind === 'build' ? getBuildDefinition(rule.id) : undefined;
      const recipe = rule.kind === 'recipe' ? getRecipe(rule.id) : undefined;
      const hadBuild = build && (legacyBuildKnown(build, knownMaterials, knowledge) ||
        world.structures.some(s => s.type === rule.id) || world.constructionSites?.some(s => s.target === rule.id));
      const hadRecipe = recipe && (legacyRecipeKnown(recipe, knownMaterials, knowledge) || craftCounts[rule.id]);
      if (hadBuild || hadRecipe) {
        ideas.push({ id: rule.id, discoveredAt: null });
        continue;
      }
    }
    if (rule.station && !stations.has(rule.station)) continue;
    if (!details.materials.every(id => materials.has(id)) || !details.knowledge.every(flag => knowledge[flag])) continue;
    if (details.needsCuttingTool && !CUTTING_TOOLS.some(id => materials.has(id))) continue;
    ideas.push({ id: rule.id, discoveredAt: saved ? now : null });
    if (saved) newIds.push(rule.id);
  }

  if (!saved || stations.size !== saved.stations.length || ideas.length !== saved.ideas.length) {
    useJournalStore.setState({ discoveryProgress: { stations: [...stations], ideas } });
  }
  for (const id of newIds) useNotificationStore.getState().queueDiscovery({ kind: 'idea', id });
}

export function watchDiscoveries() {
  syncDiscoveries();
  const stopPlayer = usePlayerStore.subscribe((player, previous) => {
    if (player.knownMaterials !== previous.knownMaterials || player.knowledge !== previous.knowledge) syncDiscoveries();
  });
  const stopWorld = useWorldStore.subscribe(({ world }, previous) => {
    if (world?.structures === previous.world?.structures) return;
    if ((useJournalStore.getState().discoveryProgress?.stations.length ?? 0) < 2) syncDiscoveries();
  });
  return () => { stopPlayer(); stopWorld(); };
}
