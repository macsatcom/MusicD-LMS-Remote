package Plugins::MallardHelper::Zones;

# THE PLAYERS, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/lms.js playerRecord / statusState / nowPlayingTrack
# (a `serverstatus` player row; a `status` answer as the transport reads it — LMS spells the mode keys with SPACES) and of
# lib/zonesview.js (the zone list, a zone's state, the queue, Now playing's library album). lib/plugin-parity.test.js holds
# it to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::Rows;
use Plugins::MallardHelper::Search;
use Plugins::MallardHelper::Views;

sub _num { Plugins::MallardHelper::Rows::_num(@_) }
sub _one { my $v = shift; defined $v && ($v eq '1' || $v eq 1) }

# A `serverstatus` players_loop row.
sub playerRecord {
	my $row = shift;
	return { id => $row->{playerid}, name => $row->{name} || $row->{playerid}, model => $row->{modelname} || $row->{model} || '',
		connected => (_one($row->{connected}) ? \1 : \0), power => (_one($row->{power}) ? \1 : \0),
		isPlayer => (!exists $row->{isplayer} || _one($row->{isplayer}) ? \1 : \0) };
}

# The playing track of a `status` answer: the row at the current index (else the first), else the stream's remoteMeta.
sub nowPlayingTrack {
	my $status = shift;
	my $idx = _num($status->{playlist_cur_index});
	my $loop = ref $status->{playlist_loop} eq 'ARRAY' ? $status->{playlist_loop} : [];
	my $cur;
	if (defined $idx) { ($cur) = grep { my $i = _num($_->{'playlist index'}); defined $i && $i == $idx } @$loop; $cur ||= $loop->[0] }
	else { $cur = $loop->[0] }
	my $src = $cur || (ref $status->{remoteMeta} eq 'HASH' ? $status->{remoteMeta} : undef) or return undef;
	my %fmt = ((exists $src->{type} ? (type => $src->{type}) : ()), (exists $src->{bitrate} ? (bitrate => $src->{bitrate}) : ()),
		rate => _num($src->{samplerate}), bits => _num($src->{samplesize}),
		(exists $src->{replay_gain} ? (gain => $src->{replay_gain}) : ()), (exists $src->{album_replay_gain} ? (albumGain => $src->{album_replay_gain}) : ()));
	return { id => (defined $src->{id} ? '' . $src->{id} : undef), title => $src->{title} || '', artist => $src->{artist} || $src->{trackartist} || $src->{albumartist} || '',
		album => $src->{album} || '', duration => _num(defined $src->{duration} ? $src->{duration} : $status->{duration}),
		coverId => Plugins::MallardHelper::Rows::coverKey($src), url => ($src->{url} ? '' . $src->{url} : undef), fmt => \%fmt };
}

# A `status` answer as the transport reads it.
sub statusState {
	my $status = shift;
	my $mode = $status->{mode} || 'stop';
	return { mode => $mode, playing => ($mode eq 'play' ? \1 : \0), time => _num($status->{time}) || 0, duration => _num($status->{duration}),
		volume => _num($status->{'mixer volume'}), muted => (_one($status->{'mixer muting'}) ? \1 : \0), index => _num($status->{playlist_cur_index}),
		total => _num($status->{playlist_tracks}) || 0, shuffle => _num($status->{'playlist shuffle'}), repeat => _num($status->{'playlist repeat'}),
		track => nowPlayingTrack($status) };
}

sub _state { my $st = shift; !$st ? 'stopped' : $st->{mode} eq 'play' ? 'playing' : $st->{mode} eq 'pause' ? 'paused' : 'stopped' }

# The zone list: every player as a zone with its one output, by name. [statusOf]: a player's status (or undef).
sub zonesOut {
	my ($players, $statusOf) = @_;
	return [ sort { Plugins::MallardHelper::Views::localeCmp($a->{display_name}, $b->{display_name}) } map {
		my $p = $_;
		+{ zone_id => $p->{id}, display_name => $p->{name}, state => _state($statusOf->($p->{id})), outputs => [ { output_id => $p->{id}, display_name => $p->{name} } ],
			model => $p->{model}, power => $p->{power}, connected => $p->{connected} };
	} @$players ];
}

# Which service a playing track streams from, by its address (lib/zonesview.js trackSource): qobuz, tidal, spotify, or undef.
sub trackSource { my $u = defined $_[0] ? '' . $_[0] : ''; $u =~ /^qobuz:/i ? 'qobuz' : $u =~ /^(?:tidal|wimp):/i ? 'tidal' : $u =~ /^spotify:/i ? 'spotify' : undef }

# A zone's state for Now playing and the transport bar (lib/zonesview.js zoneStateOut).
sub zoneStateOut {
	my ($player, $st, $fixedVol, $radioOn) = @_;
	my $t = $st && $st->{track};
	return {
		zone_id => $player->{id}, display_name => $player->{name}, state => _state($st),
		shuffle => ($st && defined $st->{shuffle} ? 0 + $st->{shuffle} : 0), repeat => ($st && defined $st->{repeat} ? 0 + $st->{repeat} : 0),
		radio => ($radioOn ? \1 : \0),
		is_play_allowed => \1, is_pause_allowed => \1, is_next_allowed => \1, is_previous_allowed => \1, is_seek_allowed => \1,
		outputs => [ { output_id => $player->{id}, display_name => $player->{name}, is_muted => ($st && $st->{muted} && ${ $st->{muted} } ? \1 : \0),
			volume => (!$fixedVol && $st && defined $st->{volume} ? { value => 0 + $st->{volume}, min => 0, max => 100, step => 1, soft_limit => 100, type => 'number' } : undef) } ],
		now_playing => ($t ? { line1 => $t->{title} || '', line2 => $t->{artist} || '', line3 => $t->{album} || '', image_key => $t->{coverId} || undef,
			length => $st->{duration} || undef, seek_position => $st->{time} || undef, fmt => $t->{fmt} || undef, source => trackSource($t->{url}) } : undef),
	};
}

# The queue from the playing track on; queue_item_id is Lyrion's own playlist index. played (item 253): the tracks
# before it, which Lyrion keeps, oldest first — the latest PLAYED_MAX; none while no track is playing (= lib/zonesview.js).
use constant PLAYED_MAX => 100;
sub _queueRow {
	my $t = shift;
	return { queue_item_id => $t->{index}, title => $t->{title} || '', subtitle => $t->{artist} || '',
		image_key => $t->{coverId} || undef, length => $t->{duration} || undef, type => $t->{type} || undef, bitrate => $t->{bitrate} || undef,
		samplerate => $t->{samplerate} || undef, samplesize => $t->{samplesize} || undef, tracknum => $t->{trackNum} || undef };
}
sub queueOut {
	my ($tracks, $curIndex) = @_;
	my $from = defined $curIndex ? $curIndex : 0;
	my @played = defined $curIndex ? grep { defined $_->{index} && $_->{index} < $from } @$tracks : ();
	splice @played, 0, @played - PLAYED_MAX if @played > PLAYED_MAX;
	return { cur_index => $curIndex, items => [ map { _queueRow($_) } grep { !defined $_->{index} || $_->{index} >= $from } @$tracks ],
		played => [ map { _queueRow($_) } @played ] };
}

# Now playing's library album: same title, the artist found in the album's — never on an empty artist.
sub nowPlayingRecord {
	my ($records, $t) = @_;
	my $na = Plugins::MallardHelper::Search::normalize($t->{artist});
	my $nt = Plugins::MallardHelper::Search::normalize($t->{album});
	return undef unless length $na && length $nt;
	my ($rec) = grep { Plugins::MallardHelper::Search::normalize($_->{title}) eq $nt && index(Plugins::MallardHelper::Search::normalize($_->{subtitle}), $na) >= 0 } @$records;
	return $rec;
}

sub nowPlayingFallback {
	my $t = shift;
	return { album => { title => $t->{album} || '', subtitle => $t->{artist} || '', image_key => $t->{coverId} || undef,
		service => (($t->{url} // '') =~ /^qobuz:/i ? 'qobuz' : undef) }, tracks => [] };
}

# A `syncgroups ?` answer: each group's member ids and names.
sub syncGroupsOf {
	my $r = shift;
	return [ map { { members => [ grep { length } split /,/, ($_->{sync_members} // '') ], names => [ grep { length } split /,/, ($_->{sync_member_names} // '') ] } }
		@{ ref $r->{syncgroups_loop} eq 'ARRAY' ? $r->{syncgroups_loop} : [] } ];
}

# A `dontstopthemusicsetting` menu: each provider and the one ticked ("0": none).
sub dstmOf {
	my $r = shift;
	my (@options, $current);
	$current = '0';
	for my $it (@{ ref $r->{item_loop} eq 'ARRAY' ? $r->{item_loop} : [] }) {
		my $cmd = ref $it eq 'HASH' && ref $it->{actions} eq 'HASH' && ref $it->{actions}{do} eq 'HASH' ? $it->{actions}{do}{cmd} : undef;
		next unless ref $cmd eq 'ARRAY' && @$cmd >= 3;
		my $key = '' . $cmd->[2];
		push @options, { key => $key, text => (defined $it->{text} && length $it->{text} ? $it->{text} : $key) };
		$current = $key if _one($it->{radio});
	}
	return { options => \@options, current => $current };
}

# A `playerpref <name> ?` answer's value (undef: none).
sub prefOf { my ($r, $name) = @_; exists $r->{_p2} ? $r->{_p2} : exists $r->{_p3} ? $r->{_p3} : exists $r->{$name} ? $r->{$name} : undef }

# What the Player pane draws in one answer (lib/zonesview.js playerSettingsOut).
sub playerSettingsOut {
	my ($id, $got, $players) = @_;
	my %prefs = map { my $v = $got->{prefs}{$_}; my $c = $v; ($_ => (defined $c && $c ne '' ? $v : undef)) } keys %{ $got->{prefs} };   # a COPY compared (JSON::XS)
	my ($player) = grep { $_->{id} eq $id } @$players;
	my ($group) = grep { my $g = $_; grep { $_ eq $id } @{ $g->{members} } } @{ $got->{groups} };
	return { id => $id, name => (defined $got->{name} ? $got->{name} : $player ? $player->{name} : ''), model => ($player ? $player->{model} : ''), power => $got->{power},
		modes => $got->{modes}, prefs => \%prefs, dstm => $got->{dstm},
		sync => { members => ($group ? [ grep { $_ ne $id } @{ $group->{members} } ] : []), others => [ map { { id => $_->{id}, name => $_->{name} } } grep { $_->{id} ne $id } @$players ] } };
}

# For the parity test.
sub _zones { my ($players, $statuses) = @_; zonesOut($players, sub { $statuses->{ $_[0] } }) }
sub _np { my ($records, $t) = @_; my $r = nowPlayingRecord($records, $t); $r ? $r->{offset} : undef }

1;
