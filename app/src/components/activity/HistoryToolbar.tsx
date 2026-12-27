import { useI18n } from '../../i18n/I18nContext';
import type { ApiCollection } from '../../types/api';
import type { HistoryShow } from '../../types/activity';
import { flattenCollections } from '../../utils/collectionTree';
import { MenuButton, MenuItem, MenuSection } from '../toolbar/MenuButton';
import { PageToolbar } from '../toolbar/PageToolbar';
import { ButtonGroup } from '../ui/ButtonGroup';

interface HistoryToolbarProps {
  show: HistoryShow;
  onShowChange: (show: HistoryShow) => void;
  collections: ApiCollection[];
  collectionId: string | undefined;
  onCollectionChange: (id: string | undefined) => void;
}

export function HistoryToolbar({ show, onShowChange, collections, collectionId, onCollectionChange }: HistoryToolbarProps) {
  const { t } = useI18n();
  const inbox = collections.find((collection) => collection.isInbox);
  const options = [...(inbox ? [{ ...inbox, depth: 0 }] : []), ...flattenCollections(collections)];
  const current = collections.find((collection) => collection.id === collectionId);

  return (
    <PageToolbar
      nav={(_density, mobile) => (
        <MenuButton label={current?.name ?? t('history.allCollections')} align="start" sheet={mobile}>
          {(close) => {
            const select = (id: string | undefined) => {
              onCollectionChange(id);
              close();
            };
            return (
              <MenuSection label={t('detail.collection')}>
                <MenuItem label={t('history.allCollections')} checked={!current} onSelect={() => select(undefined)} />
                {options.map((option) => (
                  <MenuItem
                    key={option.id}
                    label={<span style={{ paddingLeft: option.depth * 12 }}>{option.name}</span>}
                    checked={option.id === collectionId}
                    onSelect={() => select(option.id)}
                  />
                ))}
              </MenuSection>
            );
          }}
        </MenuButton>
      )}
      view={() => (
        <ButtonGroup
          mode="single"
          aria-label={t('history.show')}
          value={show}
          onChange={onShowChange}
          size="xs"
          items={[
            { value: 'mine', label: t('history.mine') },
            { value: 'agents', label: t('history.agents') },
            { value: 'all', label: t('history.all') },
          ]}
        />
      )}
    />
  );
}
