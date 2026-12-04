import { useEffect, useRef } from 'react';
import { createMentorBot, type LookDirection, type MentorBot as Bot } from '@mentor/mentor-bot';

interface Props {
  look?: LookDirection;
  talking?: boolean;
  /** Change this value to make the bot wave. */
  waveKey?: unknown;
  /** Change this value to make the bot celebrate. */
  celebrateKey?: unknown;
  className?: string;
  label?: string;
}

export function MentorBot({ look = 'center', talking = false, waveKey, celebrateKey, className, label }: Props) {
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

  useEffect(() => botRef.current?.look(look), [look]);
  useEffect(() => botRef.current?.setTalking(talking), [talking]);
  useEffect(() => {
    if (waveKey !== undefined) botRef.current?.wave();
  }, [waveKey]);
  useEffect(() => {
    if (celebrateKey !== undefined) botRef.current?.celebrate();
  }, [celebrateKey]);

  return <canvas ref={canvasRef} className={className} role="img" aria-label={label ?? 'Drona, your 3D mentor bot'} />;
}
