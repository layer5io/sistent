import { Carousel } from '../Carousel';
import { CatalogCardDesignLogo } from '../CustomCatalog';
import CustomCatalogCard, { Pattern } from '../CustomCatalog/CustomCard';
import { getHeadingText } from './helper';
import { AdditionalContainer, ContentHeading } from './style';
import { UserProfile } from './types';
export interface PatternsPerUser {
  patterns: Pattern[];
}
export interface DetailsByType {
  patterns: Pattern[];
}
interface RelatedDesignsProps {
  details: Pattern;
  type: string;
  patternsPerUser: PatternsPerUser;
  detailsByType?: DetailsByType;
  onSuggestedPatternClick: (pattern: Pattern) => void;
  userProfile?: UserProfile;
  technologySVGPath: string;
  technologySVGSubpath: string;
  orgName: string;
  fetchingOrgError: boolean;
  filterByType?: boolean;
  // RTK Query hook for a user profile by id, provided by the host app (the
  // same hook RightPanel receives). Used to resolve each card's own author.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  useGetUserProfileByIdQuery?: any;
}

interface RelatedDesignCardProps {
  pattern: Pattern;
  type: string;
  onSuggestedPatternClick: (pattern: Pattern) => void;
  userProfile?: UserProfile;
  // Owner id of the design being viewed, so the card can tell whether the
  // viewed design's owner profile is a valid fallback for this card.
  viewedOwnerUserId?: string;
  technologySVGPath: string;
  technologySVGSubpath: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  useGetUserProfileByIdQuery: any;
}

interface AuthorNameParts {
  firstName?: string;
  lastName?: string;
}

/**
 * A card's author name, preferring the looked-up profile, then the author
 * fields joined onto the pattern itself, then the viewed design's owner.
 * The pattern's own fields come before the viewed design's owner so a card
 * never names the wrong author while its lookup is still resolving. Empty
 * strings count as unavailable, so a populated field further down the chain
 * is still reached when an earlier source holds an empty name.
 */
const authorDisplayName = (
  authorProfile: AuthorNameParts | undefined,
  pattern: Pattern,
  userProfile?: UserProfile
): string => {
  const firstName =
    authorProfile?.firstName ||
    pattern.user?.firstName ||
    pattern.firstName ||
    userProfile?.firstName ||
    '';
  const lastName =
    authorProfile?.lastName ||
    pattern.user?.lastName ||
    pattern.lastName ||
    userProfile?.lastName ||
    '';
  return `${firstName} ${lastName}`.trim();
};

/**
 * The viewed design's owner profile is only a valid fallback for a card
 * whose own owner is that same user. A different author's card must never
 * be labelled with the viewed design's owner while its own lookup is
 * pending or has failed; it stays unknown until its own author resolves.
 */
const ownerFallbackProfile = (
  pattern: Pattern,
  viewedOwnerUserId: string | undefined,
  userProfile?: UserProfile
): UserProfile | undefined =>
  pattern.userId && viewedOwnerUserId && pattern.userId === viewedOwnerUserId
    ? userProfile
    : undefined;

/**
 * One card in the related-designs carousel. Resolves the card's own author
 * from its own owner id instead of reusing the viewed design's owner: the
 * "Similar Designs by Type" section lists designs by other authors, so one
 * shared profile renders the wrong author on every card. Mirrors the catalog
 * listing's per-card author lookup.
 */
const RelatedDesignCard: React.FC<RelatedDesignCardProps> = ({
  pattern,
  type,
  onSuggestedPatternClick,
  userProfile,
  viewedOwnerUserId,
  technologySVGPath,
  technologySVGSubpath,
  useGetUserProfileByIdQuery
}) => {
  // Skip the lookup when the card has no owner id, mirroring RightPanel.
  const { data: authorProfile } = useGetUserProfileByIdQuery(
    { id: pattern.userId },
    { skip: !pattern.userId }
  );
  // The viewed design's owner is only a fallback when this card belongs to
  // the same owner; otherwise the card must not borrow that identity.
  const fallbackProfile = ownerFallbackProfile(pattern, viewedOwnerUserId, userProfile);
  return (
    <CustomCatalogCard
      pattern={pattern}
      patternType={type}
      onCardClick={() => onSuggestedPatternClick(pattern)}
      UserName={authorDisplayName(authorProfile, pattern, fallbackProfile)}
      avatarUrl={authorProfile?.avatarUrl || pattern.avatarUrl || fallbackProfile?.avatarUrl}
      basePath={technologySVGPath}
      subBasePath={technologySVGSubpath}
      cardTechnologies={true}
    >
      <CatalogCardDesignLogo
        imgURL={pattern?.catalogData?.imageURL}
        height={'5.5rem'}
        width={'100%'}
        zoomEffect={false}
        type={{ type: type }}
      />
    </CustomCatalogCard>
  );
};

const RelatedDesigns: React.FC<RelatedDesignsProps> = ({
  details,
  type,
  patternsPerUser,
  detailsByType,
  onSuggestedPatternClick,
  userProfile,
  technologySVGPath,
  technologySVGSubpath,
  orgName,
  fetchingOrgError,
  filterByType,
  useGetUserProfileByIdQuery
}) => {
  const filteredPatterns = filterByType
    ? detailsByType?.patterns?.filter((pattern) => pattern.id !== details.id) || []
    : patternsPerUser?.patterns?.filter((pattern) => pattern.id !== details.id) || [];

  if (!filteredPatterns.length) return null;
  const organizationName = filterByType
    ? 'Similar Designs by Type'
    : fetchingOrgError || !orgName
      ? 'Unknown Organization'
      : orgName;

  const carouselItems = filteredPatterns.map((pattern) => {
    // The viewed design's owner is only a fallback for the same owner's
    // cards; a different author's card must not borrow that identity.
    const fallbackProfile = ownerFallbackProfile(pattern, details.userId, userProfile);
    return useGetUserProfileByIdQuery ? (
      <RelatedDesignCard
        key={pattern.id}
        pattern={pattern}
        type={type}
        onSuggestedPatternClick={onSuggestedPatternClick}
        userProfile={userProfile}
        viewedOwnerUserId={details.userId}
        technologySVGPath={technologySVGPath}
        technologySVGSubpath={technologySVGSubpath}
        useGetUserProfileByIdQuery={useGetUserProfileByIdQuery}
      />
    ) : (
      // No profile hook available: fall back to the author fields joined onto
      // the pattern itself, so the card still names its own author.
      <CustomCatalogCard
        key={pattern.id}
        pattern={pattern}
        patternType={type}
        onCardClick={() => onSuggestedPatternClick(pattern)}
        UserName={authorDisplayName(undefined, pattern, fallbackProfile)}
        avatarUrl={pattern.avatarUrl || fallbackProfile?.avatarUrl}
        basePath={technologySVGPath}
        subBasePath={technologySVGSubpath}
        cardTechnologies={true}
      >
        <CatalogCardDesignLogo
          imgURL={pattern?.catalogData?.imageURL}
          height={'5.5rem'}
          width={'100%'}
          zoomEffect={false}
          type={{ type: type }}
        />
      </CustomCatalogCard>
    );
  });
  return (
    <AdditionalContainer>
      <ContentHeading>
        <h2 style={{ margin: '0', textTransform: 'uppercase' }}>
          {filterByType
            ? organizationName
            : getHeadingText({ type, userProfile, organizationName, fetchingOrgError })}
        </h2>
      </ContentHeading>
      <Carousel items={carouselItems} scrollAmount={300} />
    </AdditionalContainer>
  );
};

export default RelatedDesigns;
