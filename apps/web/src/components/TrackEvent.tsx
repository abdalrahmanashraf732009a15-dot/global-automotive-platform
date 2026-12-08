'use client';

import { useEffect } from 'react';
import { track, type TrackProps } from '@/lib/analytics';

/**
 * Records one event when a server-rendered page mounts, and renders nothing.
 *
 * The car detail page is a server component so it can keep its metadata in <head>
 * (see the comment in that file); this is the smallest client piece that can report
 * that the page was opened without making the page dynamic.
 */
export default function TrackEvent({
  name,
  props,
  once,
}: {
  name: string;
  props?: TrackProps;
  once?: string;
}) {
  useEffect(() => {
    track(name, props ?? {}, { once: once ?? name });
  }, []);
  return null;
}
