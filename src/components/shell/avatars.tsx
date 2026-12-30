/** The two avatars of the app's own chrome: the open business (logo) and the signed-in user (photo). */
import type { Business, User } from '../../types';
import { businessInitials } from '../../utils/businessInitials';
import { imageUrl } from '../../utils/imageUrl';
import { userInitials } from '../../utils/userInitials';
import { Avatar, type AvatarProps } from '../ui';

type Size = Pick<AvatarProps, 'size'>;

export function BusinessAvatar({
  business,
  size,
}: { business: Pick<Business, 'name' | 'logo'> } & Size) {
  const initials = businessInitials(business.name);
  return (
    <Avatar
      variant="business"
      size={size}
      src={imageUrl(business.logo)}
      // The small badge has room for one letter
      initials={size === 'sm' ? initials.charAt(0) : initials}
    />
  );
}

export function UserAvatar({ user, size }: { user: User | null } & Size) {
  return <Avatar size={size} src={imageUrl(user?.photo)} initials={userInitials(user)} />;
}
