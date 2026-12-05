import { FuelGuide } from '@/components/fuelGuide';

/**
 * The Fuel tab: fuelling for training, for every athlete. Today's card from the session (or
 * the plate on a day without one), how her fuelling went, and the supplements her coach
 * has published. The food log, where her coach has turned it on, opens from here as its
 * own screen (app/food/index.tsx): Fuel is never a diary.
 */
export default function FuelTab() {
  return <FuelGuide />;
}
