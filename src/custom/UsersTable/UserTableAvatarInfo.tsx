import { Avatar, Box, Grid2, Typography } from '../../base';
import { MESHERY_CLOUD_PROD } from '../../constants/constants';

import { PersonIcon } from '../../icons';
import { useTheme } from '../../theme';

interface UserTableAvatarInfoProps {
  userId: string;
  userName: string;
  userEmail: string;
  profileUrl?: string;
}

const UserTableAvatarInfo: React.FC<UserTableAvatarInfoProps> = ({
  userId,
  userName,
  userEmail,
  profileUrl
}): JSX.Element => {
  const theme = useTheme();
  const handleProfileClick = (): void => {
    // Without an id there is no profile to open, only /user/undefined.
    if (!userId) {
      return;
    }
    window.open(`${MESHERY_CLOUD_PROD}/user/${userId}`);
  };

  return (
    <Grid2 container sx={{ alignItems: 'center' }}>
      <Grid2>
        <Box
          sx={{
            color: theme.palette.text.default,
            mr: 2,
            cursor: 'pointer'
          }}
        >
          <Avatar onClick={handleProfileClick} alt={userName} src={profileUrl}>
            {profileUrl ? '' : <PersonIcon />}
          </Avatar>
        </Box>
      </Grid2>
      <Grid2 size="grow">
        {userName}
        <Typography variant="body2" color={theme.palette.text.disabled}>
          {userEmail}
        </Typography>
      </Grid2>
    </Grid2>
  );
};

export default UserTableAvatarInfo;
