import type { Meta } from '@storybook/react';
import {
  Alert,
  Badge,
  Button,
  Card,
  LevelBadge,
  SourceLink,
  SpecList,
  Tabs,
  TextField,
} from './index';

const meta: Meta = { title: 'Components' };
export default meta;

export const Buttons = () => (
  <>
    <Button>Primary</Button> <Button variant="secondary">Secondary</Button>{' '}
    <Button disabled>Disabled</Button>
  </>
);
export const Cards = () => <Card>Card content. المحتوى بالعربية.</Card>;
export const Badges = () => (
  <>
    <Badge>Neutral</Badge> <Badge tone="verified">Verified</Badge>{' '}
    <Badge tone="warning">Warning</Badge> <LevelBadge level={3} label="Level 3" />
  </>
);
export const TextFields = () => (
  <>
    <TextField label="Email" type="email" />
    <TextField label="Email" error="Enter a valid email" defaultValue="x" />
  </>
);
export const Alerts = () => (
  <>
    <Alert>Information</Alert>
    <br />
    <Alert tone="error">Something went wrong</Alert>
  </>
);
export const TabsStory = () => (
  <Tabs
    tabs={[
      { id: 'a', label: 'Engine', content: 'Engine tab' },
      { id: 'b', label: 'Sources', content: 'Sources tab' },
    ]}
  />
);
export const Specs = () => (
  <SpecList
    items={[
      { label: 'Power (hp)', value: 228, unknownText: 'n/a' },
      { label: 'Height (mm)', value: null, unknownText: 'Not published' },
    ]}
  />
);
export const Sources = () => (
  <SourceLink
    name="Toyota GR86 brochure"
    url="https://www.toyota.com/content/dam/toyota/brochures/pdf/2022/gr86_ebrochure.pdf"
    retrieved="2026-12-03"
  />
);
