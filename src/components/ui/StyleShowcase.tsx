import { Button } from './Button';
import { CodeMotif } from './CodeMotif';
import { IconButton } from './IconButton';
import { Progress } from './Progress';
import { StatusMessage } from './StatusMessage';
import { TextInput } from './TextInput';

type StyleShowcaseProps = {
  productName: string;
};

export function StyleShowcase({ productName }: StyleShowcaseProps) {
  return (
    <main className="showcase full-viewport-panel">
      <CodeMotif className="showcase__motif" />
      <p className="eyebrow">Foundation / playful code system</p>
      <h1>{productName}</h1>
      <p className="showcase__lede">Big type, bright syntax, and generous breathing room for stories that celebrate the commits behind the code.</p>
      <div className="showcase__controls">
        <TextInput hint="Public GitHub data only." label="GitHub username" placeholder="octocat" />
        <div className="showcase__actions">
          <Button>Generate a story</Button>
          <Button tone="secondary">Save for later</Button>
          <IconButton label="Close preview">×</IconButton>
        </div>
        <StatusMessage title="Ready when you are" tone="success">Your Wrapped will only include public activity.</StatusMessage>
        <Progress label="Gathering the good stuff" value={66} />
      </div>
    </main>
  );
}
