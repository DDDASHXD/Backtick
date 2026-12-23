import * as React from "react";
import type { Peer as CollabPeer } from "@backticknotes/plugin-sdk";
export declare const CollabPresence: ({ local, peers, className, }: {
    local: CollabPeer | null;
    peers: CollabPeer[];
    className?: string;
}) => React.JSX.Element | null;
