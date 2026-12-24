export type TagKey = string | null;
export type TagMatch = "and" | "or";
export type TagOption = {
    tag: TagKey;
    count: number;
};
export declare const tagLabel: (tag: TagKey) => string;
