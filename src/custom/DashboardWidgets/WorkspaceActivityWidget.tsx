import type { components as EventComponents } from '@meshery/schemas/constructs/v1beta3/event/Event';
import { SelectChangeEvent } from '@mui/material';
import { styled } from '@mui/material/styles';
import moment from 'moment';
import {
  Box,
  Button,
  Card,
  CardActions,
  CircularProgress,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  Typography
} from '../../base';
import { iconMedium } from '../../constants/iconsSizes';
import { WorkspaceIcon } from '../../icons';
import { useTheme } from '../../theme';
import { CustomTooltip } from '../CustomTooltip';
import { CanonicalWorkspace } from '../Workspaces/types';
import {
  splitDescriptionIntoSegments,
  workspaceActivityLinkTargets,
  type WorkspaceActivityDesignMetadata,
  type WorkspaceActivityLinkBuilders
} from './workspaceActivityLinks';

export type { WorkspaceActivityLinkBuilders } from './workspaceActivityLinks';

type CanonicalEventResult = EventComponents['schemas']['EventResult'];

// A row of the workspace activity feed, derived from the canonical v1beta3
// `EventResult`. `createdAt` and `description` stay required because the row
// renders each one directly. The other identity fields are optional so a row
// that only has those two still type-checks.
//
// `owner`, `firstName`, `lastName`, and `email` are picked from EventResult,
// so a rename upstream fails here. `id`, `actedUpon`, and `metadata` are not
// declared on EventResult in @meshery/schemas 1.3.44. Cloud workspace events
// still emit them, so they are intersected locally. The RequiresKey
// suppressions in schemaConstructAliases.ts expire (TS2578) when the construct
// gains each key. Fold that key into the Pick at that point.
type Activity = Required<Pick<CanonicalEventResult, 'createdAt' | 'description'>> &
  Partial<Pick<CanonicalEventResult, 'owner' | 'firstName' | 'lastName' | 'email'>> & {
    id?: string;
    actedUpon?: string;
    metadata?: WorkspaceActivityDesignMetadata;
  };

// The workspace-selector projection: only the two fields this widget renders,
// derived from the canonical v1beta3 construct so a rename upstream fails here
// rather than silently rendering `undefined`.
type Workspace = Pick<CanonicalWorkspace, 'id' | 'name'>;

interface WorkspaceActivityCardProps {
  selectedWorkspace: string;
  handleWorkspaceChange: (event: SelectChangeEvent<unknown>) => void;
  activities: Activity[];
  workspaces: Workspace[];
  isEventsLoading: boolean;
  workspacePagePath: string;
  linkBuilders?: WorkspaceActivityLinkBuilders;
  // When true, and the feed is not loading, an empty feed shows an error
  // instead of the empty state.
  isEventsError?: boolean;
}

const StyledCard = styled(Card)(({ theme }) => ({
  padding: '1rem',
  height: '100%',
  overflowY: 'auto',
  backgroundColor:
    theme.palette.mode === 'dark' ? theme.palette.background.card : theme.palette.common.white
}));

const HeaderBox = styled(Box)({
  display: 'flex',
  justifyContent: 'space-between',
  marginBottom: '8px'
});

const TitleWrapper = styled('div')({
  display: 'flex',
  gap: '0.5rem',
  alignItems: 'center'
});

const StyledSelect = styled(Select)({
  maxWidth: '40%'
});

const LoaderBox = styled(Box)({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  height: '65%'
});

const StyledList = styled(List)({
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem'
});

const ActivityWrapper = styled('div')({
  width: 'fit-content'
});

const StyledListItem = styled(ListItem)({
  cursor: 'default',
  padding: '0'
});

const StyledListItemText = styled(ListItemText)({
  margin: 0,
  paddingLeft: '0.5rem'
});

const EmptyStateTypography = styled(Typography)(({ theme }) => ({
  margin: '0.5rem',
  color: theme.palette.background.neutral?.pressed
}));

// Same brand color markdown anchors use for hyperlinks.
const ActivityLink = styled('a')(({ theme }) => ({
  color: theme.palette.background.brand?.default,
  cursor: 'pointer',
  textDecoration: 'none',
  '&:hover': {
    textDecoration: 'underline'
  }
}));

const WorkspaceActivityCard: React.FC<WorkspaceActivityCardProps> = ({
  selectedWorkspace,
  handleWorkspaceChange,
  activities,
  workspaces,
  isEventsLoading,
  workspacePagePath,
  linkBuilders,
  isEventsError = false
}) => {
  const theme = useTheme();

  const iconsProps = {
    fill: theme.palette.icon?.default,
    primaryFill: theme.palette.icon?.default,
    secondaryFill: theme.palette.icon.disabled,
    opacity: 0.6,
    iconMedium
  };

  const descriptionFor = (activity: Activity) => {
    const targets = workspaceActivityLinkTargets(
      activity,
      workspaces ?? [],
      selectedWorkspace,
      linkBuilders
    );
    const segments = splitDescriptionIntoSegments(activity.description, targets);
    if (!segments.some((segment) => segment.kind === 'link')) {
      return activity.description;
    }
    return segments.map((segment, segmentIndex) =>
      segment.kind === 'link' ? (
        <ActivityLink key={`${segment.href}-${segmentIndex}`} href={segment.href}>
          {segment.text}
        </ActivityLink>
      ) : (
        <span key={`text-${segmentIndex}`}>{segment.text}</span>
      )
    );
  };

  return (
    <StyledCard>
      <HeaderBox>
        <TitleWrapper>
          <WorkspaceIcon {...iconsProps} />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            WORKSPACE ACTIVITY
          </Typography>
        </TitleWrapper>

        <StyledSelect
          value={selectedWorkspace}
          onChange={handleWorkspaceChange}
          displayEmpty
          variant="standard"
          size="medium"
        >
          {workspaces?.map((workspace) => (
            <MenuItem key={workspace.id} value={workspace.id}>
              {workspace.name}
            </MenuItem>
          ))}
        </StyledSelect>
      </HeaderBox>
      {isEventsLoading ? (
        <LoaderBox>
          <CircularProgress />
        </LoaderBox>
      ) : activities?.length > 0 ? (
        <StyledList>
          {activities?.map((activity, index) => (
            <CustomTooltip
              key={index}
              title={moment(activity.createdAt).format('LLLL')}
              arrow
              placement="right"
            >
              <ActivityWrapper>
                <StyledListItem disableGutters component="div">
                  <StyledListItemText
                    primary={
                      <span>
                        <strong>{moment(activity.createdAt).format('MMM D')}:</strong>{' '}
                        {descriptionFor(activity)}
                      </span>
                    }
                  />
                </StyledListItem>
              </ActivityWrapper>
            </CustomTooltip>
          ))}
        </StyledList>
      ) : (
        <EmptyStateTypography variant="body1" align="left">
          {isEventsError
            ? 'Unable to load workspace activity.'
            : 'No activities found for this workspace.'}
        </EmptyStateTypography>
      )}
      <CardActions>
        <Button disabled={false} variant="contained" href={workspacePagePath} size="large">
          All Workspaces
        </Button>
      </CardActions>
    </StyledCard>
  );
};

export default WorkspaceActivityCard;
