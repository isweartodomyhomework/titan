"use client";

import { createContext, useContext } from "react";

/**
 * Whether the widgets draw in the phone and tablet Panel drawer (roomy,
 * below `xl`) instead of the right column. A widget too big for the
 * half-height drawer (the 440px mini chat, #1334) draws a short card there.
 */
const Ctx = createContext(false);

export const WidgetRoomyProvider = Ctx;

export const useWidgetRoomy = () => useContext(Ctx);
