import { skillLevels } from "@/lib/skill-level";

export function SkillOptions({ showRatings = false }: { showRatings?: boolean }) {
  const options = Object.entries(skillLevels).map(([value, { label, doublesRating }]) => (
    <option key={value} value={value}>{label}{showRatings && ` · ${doublesRating}`}</option>
  ));

  return (
    <>
      <option value="">Unrated</option>
      {showRatings ? <optgroup label="DUPR doubles rating guide">{options}</optgroup> : options}
    </>
  );
}
