import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
declare const Progress: ({ className, children, value, ...props }: ProgressPrimitive.Root.Props) => import("react").JSX.Element;
declare const ProgressTrack: ({ className, ...props }: ProgressPrimitive.Track.Props) => import("react").JSX.Element;
declare const ProgressIndicator: ({ className, ...props }: ProgressPrimitive.Indicator.Props) => import("react").JSX.Element;
declare const ProgressLabel: ({ className, ...props }: ProgressPrimitive.Label.Props) => import("react").JSX.Element;
declare const ProgressValue: ({ className, ...props }: ProgressPrimitive.Value.Props) => import("react").JSX.Element;
export { Progress, ProgressTrack, ProgressIndicator, ProgressLabel, ProgressValue };
