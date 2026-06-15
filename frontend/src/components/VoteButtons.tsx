interface Props {
  likeCount: number;
  dislikeCount: number;
  onVote: (value: 1 | -1) => void;
}

export default function VoteButtons({ likeCount, dislikeCount, onVote }: Props) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={() => onVote(1)}
        className="rounded-full bg-[#1b1a18] px-4 py-2 text-sm text-[#f8f3eb] transition hover:bg-black"
      >
        Like ({likeCount})
      </button>
      <button
        onClick={() => onVote(-1)}
        className="rounded-full border border-[#c68d76] bg-[#fff1ea] px-4 py-2 text-sm text-[#8f4028] transition hover:bg-[#fde8de]"
      >
        Dislike ({dislikeCount})
      </button>
    </div>
  );
}
