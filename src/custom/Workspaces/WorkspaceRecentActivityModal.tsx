import type { components as EventComponents } from '@meshery/schemas/constructs/v1beta3/event/Event';
import AccessTimeFilledIcon from '@mui/icons-material/AccessTimeFilled';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Box,
  CircularProgress,
  Divider,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Typography
} from '../../base';
import { iconLarge, iconXSmall } from '../../constants/iconsSizes';
import { DesignIcon, EnvironmentIcon, TeamsIcon, ViewIcon, WorkspaceIcon } from '../../icons';
import { useTheme } from '../../theme';
import { getFormatDate, getFullFormattedTime } from '../../utils';
import { CustomTooltip } from '../CustomTooltip';
import { Modal, ModalBody, ModalFooter } from '../Modal';

type CanonicalEventResult = EventComponents['schemas']['EventResult'];
type CanonicalEventsPage = EventComponents['schemas']['EventsPage'];

/**
 * A workspace activity row, derived from the canonical v1beta3 `EventResult`.
 *
 * The four canonical fields are required here rather than optional: the row
 * renders each one directly and has no fallback. `avatarUrl` is added because
 * the server emits it (meshery-cloud `models.EventResult`, `json:"avatarUrl"`)
 * but the canonical construct does not model it - see
 * https://github.com/meshery/schemas/issues/1145. Drop the addition once that
 * lands.
 */
type EventData = Required<
  Pick<CanonicalEventResult, 'createdAt' | 'description' | 'firstName' | 'lastName'>
> & {
  avatarUrl: string;
};

/** The canonical `EventsPage`, narrowed to the fields this modal paginates on. */
type EventsResponse = Required<Pick<CanonicalEventsPage, 'totalCount'>> & {
  /** Omitted by servers that encode the canonical Go type, which drops a zero page. */
  page?: CanonicalEventsPage['page'];
  data: EventData[];
};

interface RecentActivityModalProps {
  workspaceId: string;
  workspaceName: string;
  open: boolean;
  handleClose: () => void;
  useGetEventsOfWorkspaceQuery: (
    params: {
      workspaceId: string;
      page: number;
      pagesize: number;
    },
    options?: { skip: boolean }
  ) => {
    data?: EventsResponse;
    isLoading: boolean;
    isFetching: boolean;
  };
}

const WorkspaceRecentActivityModal: React.FC<RecentActivityModalProps> = ({
  workspaceId,
  workspaceName,
  open,
  handleClose,
  useGetEventsOfWorkspaceQuery
}) => {
  const [page, setPage] = useState<number>(0);
  const _pageSize = 25;
  const [allEvents, setAllEvents] = useState<EventData[]>([]);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const _observer = useRef<IntersectionObserver | null>(null);
  const _loaderRef = useRef<HTMLDivElement | null>(null);

  const {
    data: eventsData,
    isLoading: isEventsLoading,
    isFetching
  } = useGetEventsOfWorkspaceQuery(
    {
      workspaceId,
      page: page,
      pagesize: _pageSize
    },
    { skip: !open }
  );

  // Update events when data is fetched
  useEffect(() => {
    // `data` still holds the previous page while the requested one is loading
    if (eventsData && (eventsData.page ?? 0) === page) {
      if (page === 0) {
        setAllEvents(eventsData.data);
      } else {
        setAllEvents((prev) => [...prev, ...eventsData.data]);
      }

      // Check if we've loaded all events
      setHasMore((page + 1) * _pageSize < eventsData.totalCount);
    }
  }, [eventsData, page, _pageSize]);

  // Reset pagination when modal opens
  useEffect(() => {
    if (open) {
      setPage(0);
      setAllEvents([]);
      setHasMore(true);
    }
  }, [open]);

  // Callback for the IntersectionObserver
  const lastEventElementRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (isEventsLoading || isFetching) return;

      // Disconnect previous observer if it exists
      if (_observer.current) _observer.current.disconnect();

      // Create a new observer
      _observer.current = new IntersectionObserver((entries) => {
        // If the loader element is visible and we have more data to load
        if (entries[0].isIntersecting && hasMore) {
          setPage((prevPage) => prevPage + 1);
        }
      });

      // Observe the loader element
      if (node) _observer.current.observe(node);
    },
    [isEventsLoading, isFetching, hasMore]
  );
  const theme = useTheme();
  const getImage = (description: string) => {
    const availableTypes = ['design', 'view', 'environment', 'team'];
    const type = availableTypes.find((type) => description.includes(type));

    switch (type) {
      case 'design':
        return <DesignIcon {...iconXSmall} />;
      case 'view':
        return <ViewIcon {...iconXSmall} />;
      case 'environment':
        return <EnvironmentIcon {...iconXSmall} fill={theme.palette.icon.default} />;
      case 'team':
        return <TeamsIcon {...iconXSmall} primaryFill={theme.palette.icon.default} fill="" />;
      default:
        return <WorkspaceIcon {...iconXSmall} fill={theme.palette.icon.default} />;
    }
  };

  return (
    <>
      <Modal
        title={`"${workspaceName}" Recent Activity`}
        open={open}
        closeModal={handleClose}
        headerIcon={<AccessTimeFilledIcon />}
        maxWidth="md"
      >
        <ModalBody style={{ maxHeight: '40rem' }}>
          {page === 0 && isEventsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', padding: 4 }}>
              <CircularProgress />
            </Box>
          ) : allEvents.length > 0 ? (
            <>
              {allEvents.map((data, index) => (
                <List
                  sx={{ width: '100%', padding: '0' }}
                  key={`${data.createdAt}-${data.description}-${index}`}
                >
                  <ListItem
                    style={{ padding: '0' }}
                    alignItems="flex-start"
                    secondaryAction={
                      <Box
                        sx={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-end',
                          gap: 0.2
                        }}
                      >
                        {getImage(data.description)}
                        <CustomTooltip title={getFullFormattedTime(data.createdAt)}>
                          <div>
                            <Typography
                              variant="caption"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                fontStyle: 'italic'
                              }}
                            >
                              Updated At: {getFormatDate(data.createdAt)}
                            </Typography>
                          </div>
                        </CustomTooltip>
                      </Box>
                    }
                  >
                    <ListItemAvatar
                      style={{
                        minWidth: '0',
                        marginTop: '0.75rem',
                        marginRight: '1rem'
                      }}
                    >
                      <Avatar alt={data.firstName} src={data.avatarUrl} sx={iconLarge} />
                    </ListItemAvatar>
                    <ListItemText
                      primary={data.firstName + ' ' + data.lastName}
                      secondary={<>{data.description}</>}
                    />
                  </ListItem>
                  <Divider />
                </List>
              ))}

              {/* The loader element that will trigger the next page load */}
              <div
                ref={hasMore ? lastEventElementRef : null}
                style={{ height: '20px', width: '100%' }}
              />

              {isFetching && (
                <Box
                  sx={{ display: 'flex', justifyContent: 'center', padding: 2 }}
                  ref={_loaderRef}
                >
                  <CircularProgress size={24} />
                </Box>
              )}

              {!hasMore && allEvents.length > 0 && (
                <Typography variant="body2" color="textSecondary" style={{ textAlign: 'center' }}>
                  No more activities to load
                </Typography>
              )}
            </>
          ) : (
            <Box sx={{ display: 'flex', justifyContent: 'center', padding: 4 }}>
              <Typography variant="body2" color="textSecondary">
                No recent activity found for this workspace.
              </Typography>
            </Box>
          )}
        </ModalBody>
        <ModalFooter variant="filled">
          <></>
        </ModalFooter>
      </Modal>
    </>
  );
};

export default WorkspaceRecentActivityModal;
