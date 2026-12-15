import { useState } from 'react';
import { TeamMember } from '../types';

interface AvatarProps {
  member: TeamMember;
  size?: 'sm' | 'md';
}

export function Avatar({ member, size = 'sm' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dimensionClass = size === 'sm' ? 'w-6 h-6 text-[10px]' : 'w-8 h-8 text-xs';

  if (imgFailed || !member.avatarUrl) {
    return (
      <span
        className={`${dimensionClass} inline-flex items-center justify-center rounded-full bg-[#EEECE9] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] font-semibold shrink-0 select-none border border-[#E7E5E2] dark:border-[#3A3733]`}
        title={member.name}
      >
        {member.initials}
      </span>
    );
  }

  return (
    <img
      src={member.avatarUrl}
      alt={member.name}
      title={`${member.name} — ${member.role}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dimensionClass} rounded-full object-cover shrink-0 ring-1 ring-[#E7E5E2] dark:ring-[#3A3733]`}
    />
  );
}
