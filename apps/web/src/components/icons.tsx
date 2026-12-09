import { AirVent, Bike, Factory, Refrigerator, WashingMachine, Wrench, type LucideProps } from 'lucide-react';

const MAP = { bike: Bike, 'air-vent': AirVent, 'washing-machine': WashingMachine, refrigerator: Refrigerator, factory: Factory, wrench: Wrench };

export function CategoryIcon({ name, ...props }: { name?: string | null } & LucideProps) {
  const Icon = MAP[(name ?? 'wrench') as keyof typeof MAP] ?? Wrench;
  return <Icon {...props} />;
}
