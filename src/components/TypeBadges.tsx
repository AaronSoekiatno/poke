export function TypeBadges({ types }: { types: string[] }) {
  return (
    <span className="type-badges">
      {types.map(type => <span key={type} className={`type-${type}`}>{type}</span>)}
    </span>
  );
}
