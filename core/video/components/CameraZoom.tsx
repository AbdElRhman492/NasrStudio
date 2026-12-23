import React from 'react';
import type { Timeline } from '../../schema';
import { STAGE } from '../layout';
import { viewAt } from '../lib/camera';
import { viewRect } from '../lib/geometry';

/**
 * The only layer that moves with the camera. Everything inside it uses the page's own CSS pixels, as they were recorded,
 * and the change to the size of the film happens here only. It is always ltr, so left and top mean what the browser means.
 */
export const CameraZoom: React.FC<{ timeline: Timeline; frame: number; children: React.ReactNode }> = ({
  timeline, frame, children,
}) => {
  const { viewport } = timeline;
  const shown = viewRect(viewAt(timeline, frame), viewport);
  const scale = STAGE.w / shown.w;
  return (
    <div
      dir="ltr"
      style={{
        position: 'absolute', left: 0, top: 0, width: viewport.width, height: viewport.height,
        transformOrigin: '0 0', transform: `scale(${scale}) translate(${-shown.x}px, ${-shown.y}px)`,
      }}
    >
      {children}
    </div>
  );
};
