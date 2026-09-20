import type { WrappedResponseV1 } from '../../../../shared/contracts';

export interface RhythmSlideProps {
  data: WrappedResponseV1;
}

const BAND_LABELS: Record<string, string> = {
  NIGHT: 'late at night (UTC)',
  MORNING: 'in the morning (UTC)',
  AFTERNOON: 'in the afternoon (UTC)',
  EVENING: 'in the evening (UTC)',
};

function formatHour(utcHour: number): string {
  const period = utcHour < 12 ? 'AM' : 'PM';
  const hour12 = utcHour % 12 === 0 ? 12 : utcHour % 12;
  return `${hour12}:00 ${period} UTC`;
}

export function RhythmSlide({ data }: RhythmSlideProps) {
  const { activityTime, archetype } = data;

  return (
    <div className="slide slide--rhythm">
      {activityTime.available ? (
        <p>
          {activityTime.value.kind === 'PEAK_HOUR'
            ? `You're most active around ${formatHour(activityTime.value.utcHour)}.`
            : `You're most active ${BAND_LABELS[activityTime.value.band]}.`}
        </p>
      ) : null}

      <p className="slide__archetype-name">{archetype.displayName}</p>
      <p>{archetype.explanation}</p>
    </div>
  );
}
