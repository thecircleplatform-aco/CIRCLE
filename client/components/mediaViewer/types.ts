/** One slide in the web viewer carousel / thumbnail strip */
export type WebGalleryItem = {
  messageId: string;
  imageUrl: string;
  thumbnailUrl?: string;
};

export type MediaViewerProps = {
  visible: boolean;
  /** Full-size image (HTTPS or file URI) */
  imageUrl: string;
  thumbnailUrl?: string;
  /** Ignored on web chrome until auth; still used on mobile */
  senderName: string;
  createdAt: number;
  messageId: string;
  /** Chat sticker / GIF sticker layout — shows add/remove sticker library actions. */
  isSticker?: boolean;
  /** Message is in the local starred set (favourites). */
  isStarred?: boolean;
  /** Multi-image web carousel; omit to show a single image */
  galleryItems?: WebGalleryItem[];
  /** 1-based position when carousel support lands */
  imageIndex?: number;
  imageTotal?: number;
  onClose: () => void;
  onGoToMessage: (messageId: string) => void;
  onReply: (messageId: string) => void;
  onReact: (messageId: string, emoji: string) => void;
  onStar: (messageId: string) => void;
  onPin: (messageId: string) => void;
  onForward: (messageId: string) => void;
  onDownload: (messageId: string, imageUrl: string) => void;
  /** After saving from the in-viewer image editor — parent may refresh viewer URL. */
  onImageEdited?: (messageId: string, publicUrl: string) => void;
  /** Save current image into local sticker library (Saved from chat pack). */
  onAddStickerToLibrary?: (imageUrl: string) => void | Promise<void>;
  /** Remove a sticker that was saved from this image URL. */
  onRemoveStickerFromLibrary?: (imageUrl: string) => void | Promise<void>;
};
