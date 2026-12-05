import { useEffect, useRef } from 'react';
import { createMentorBot, type Expression, type LookDirection, type MentorBot as Bot } from '@mentor/mentor-bot';

/** Drona in 3D: the floating robot with a face (see @mentor/mentor-bot). */

/** A feeling to show; change `key` to show the same one again. */
export interface Mood {
  expression: Expression;
  key?: unknown;
  seconds?: number;
}

interface Props {
  look?: LookDirection;
  talking?: boolean;
  /** Change this value to make the bot wave. */
  waveKey?: unknown;
  /** Change this value to make the bot celebrate. */
  celebrateKey?: unknown;
  /** Drona's face: smile, wow, sad, thinking… */
  mood?: Mood | null;
  className?: string;
  label?: string;
}

export function MentorBot({ look = 'center', talking = false, waveKey, celebrateKey, mood, className, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const botRef = useRef<Bot | null>(null);

  useEffect(() => {
    const bot = createMentorBot(canvasRef.current!);
    botRef.current = bot;
    bot.wave();
    return () => {
      bot.dispose();
      botRef.current = null;
    };
  }, []);

  useEffect(() => {
    botRef.current?.look(look);
  }, [look]);
  useEffect(() => {
    botRef.current?.setTalking(talking);
  }, [talking]);
  useEffect(() => {
    if (waveKey !== undefined) botRef.current?.wave();
  }, [waveKey]);
  useEffect(() => {
    if (celebrateKey !== undefined) botRef.current?.celebrate();
  }, [celebrateKey]);
  useEffect(() => {
    if (mood) botRef.current?.setExpression(mood.expression, mood.seconds);
  }, [mood?.expression, mood?.key, mood?.seconds]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={canvasRef} className={className} role="img" aria-label={label ?? 'Drona, your 3D mentor bot'} />;
}
