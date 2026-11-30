import type { SimulatorAdapter } from '../adapters/simulatorAdapter';

export type SimulatorDrawerProps = {
  adapter: SimulatorAdapter;
  onReset: () => void;
};

export default function SimulatorDrawer(props: SimulatorDrawerProps) {
  return <div>SimulatorDrawer (TODO T2)</div>;
}
