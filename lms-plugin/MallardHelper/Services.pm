package Plugins::MallardHelper::Services;

# THE STREAMING SERVICES, IN THE PLUGIN (bug-list item 70, Step 3): ports of lib/services.js (which services Lyrion has,
# which are signed in: the root menu read, a probe that failed or came back empty while Lyrion settles keeps what was
# last known) and of lib/onlinelib.js (the streaming albums in the library, and why there may be none, in the words both
# apps show). lib/plugin-parity.test.js holds them to the server's. Change one, change both.

use strict;
use Plugins::MallardHelper::JS;

our @SERVICE_TAGS = qw(qobuz tidal deezer spotty);
our %SERVICE_LABEL = (qobuz => 'Qobuz', tidal => 'TIDAL', deezer => 'Deezer', spotty => 'Spotify', music247e => 'YouSee/Telmore Musik');
our @PREFS = ('plugin.state:OnlineLibrary', 'plugin.onlinelibrary:enable_PLUGIN_QOBUZ', 'plugin.onlinelibrary:enable_PLUGIN_TIDAL', 'plugin.qobuz:dontImportPurchases');

# The Lyrion command a rescan choice sends (item 160) = lib/onlinelib.js rescanCommand: "full" is wipecache (Lyrion's
# "Clear library and rescan everything"; `rescan full` is a plain rescan), the partial scans `rescan <mode>`, else `rescan`.
sub rescanCommand {
	my $mode = shift;
	$mode = '' unless defined $mode && !ref $mode;
	return ['wipecache'] if $mode eq 'full';
	return ['rescan', $mode] if $mode eq 'playlists' || $mode eq 'onlinelibrary';
	return ['rescan'];
}

sub _isNum { Plugins::MallardHelper::JS::isNum(@_) }
# JavaScript's truthiness of a JSON value (the text "0" is true there).
sub _truthy { my $v = shift; return 0 unless defined $v; return ($$v ? 1 : 0) if ref $v && ref $v ne 'HASH' && ref $v ne 'ARRAY'; return 1 if ref $v; return $v != 0 ? 1 : 0 if _isNum($v); return length $v ? 1 : 0 }

# The probed tags: the known services, then any other app Lyrion names, each once.
sub tagsOf { my $apps = shift; my %seen; [ grep { !$seen{$_}++ } @SERVICE_TAGS, map { $_->{tag} } @$apps ] }

# A service's state from its root menu (once `can` didn't say no).
sub rootStatus {
	my ($tag, $r) = @_;
	my $items = (ref $r eq 'HASH' && ref $r->{item_loop} eq 'ARRAY') ? $r->{item_loop} : [];
	my @real = grep { ref $_ eq 'HASH' ? %$_ : _truthy($_) } @$items;
	my $ta = ref $r eq 'HASH' && ref $r->{window} eq 'HASH' ? $r->{window}{textarea} : undef;
	return { tag => $tag, installed => \1, usable => \0, notice => (_truthy($ta) ? '' . $ta : 'Not signed in'), empty => (_truthy($ta) ? \0 : \1) } unless @real;
	return { tag => $tag, installed => \1, usable => \1, notice => undef };
}

# What a probe decides: { list, failed }. [names]: Lyrion's own names for apps (tag → name).
sub decide {
	my ($tags, $results, $before, $names, $settling) = @_;
	my %was = map { ($_->{tag} => $_) } @$before;
	my (@list, $failed);
	for my $i (0 .. $#$tags) {
		my ($tag, $st) = ($tags->[$i], $results->[$i]);
		if ($st && (_truthy($st->{failed}) || (_truthy($st->{empty}) && $settling))) {
			$failed = 1;
			push @list, $was{$tag} if $was{$tag};   # what was last known of it, until a probe answers
			next;
		}
		next unless $st && _truthy($st->{installed});
		push @list, { tag => $tag, name => ($SERVICE_LABEL{$tag} || $names->{$tag} || $tag), installed => \1, usable => (_truthy($st->{usable}) ? \1 : \0), notice => ($st->{notice} || undef) };
	}
	return { list => \@list, failed => ($failed ? \1 : \0) };
}

# The sentence for one service, and whether it describes a problem the owner can fix.
sub sayFor {
	my ($name, $imported, $onlineOn, $importEnabled) = @_;
	return { say => "$imported $name album" . ($imported == 1 ? '' : 's') . ' in your library.', problem => \0 } if $imported > 0;
	return { problem => \1, say => "LMS\x{2019}s Online Music Library integration is off, so your $name favourites stay inside the $name plugin and never reach the library. Turn it on in LMS\x{2019}s settings (Online Music Library), then rescan with Only rescan online music library." }
		if defined $onlineOn && !$onlineOn;
	return { problem => \1, say => "LMS has $name import switched off \x{2014} it does that by itself if it ever looked before your $name account was signed in. Turn $name back on in LMS\x{2019}s Online Music Library settings, then rescan with Only rescan online music library." }
		if defined $importEnabled && !$importEnabled;
	return { problem => \0, say => "No $name albums in your library yet. LMS imports the albums you\x{2019}ve favourited in $name (not every album you\x{2019}ve played): rescan with Only rescan online music library to fetch them." };
}

# A service whose plugin is gone with its albums still in Lyrion's library (item 159): they can't play; Clear takes them out.
sub goneSay {
	my ($name, $n) = @_;
	return { problem => \1, say => "$n $name album" . ($n == 1 ? ' is' : 's are') . " still in Lyrion\x{2019}s library, but the $name plugin isn\x{2019}t installed, so " . ($n == 1 ? 'it' : 'they') . " can\x{2019}t play. Clear " . ($n == 1 ? 'it' : 'them') . " to take " . ($n == 1 ? 'it' : 'them') . " out." };
}

# GET /api/library/online's answer. [prefs]: { olState, qobuz, tidal, purchases }, each text or undef when unset.
sub onlineAnswer {
	my ($records, $prefs, $list, $builtAt, $known) = @_;   # [known]: the services' list is an answer (one not in it is not installed)
	my %counts = (qobuz => 0, tidal => 0, spotty => 0, music247e => 0, local => 0);
	my %by = (qobuz => 'qobuz', tidal => 'tidal', spotify => 'spotty', yousee => 'music247e', telmore => 'music247e');
	$counts{ $by{ $_->{source} // '' } || 'local' }++ for @$records;
	my $installed = sub { my $tag = shift; my ($s) = grep { $_->{tag} eq $tag } @$list; $s ? (_truthy($s->{installed}) ? \1 : \0) : ($known ? \0 : undef) };
	my $onlineOn = defined $prefs->{olState} ? ($prefs->{olState} eq 'enabled' ? 1 : 0) : undef;
	my $service = sub {
		my ($tag, $imported, $importOn) = @_;
		my $importEnabled = defined $importOn ? ($importOn eq '1' ? 1 : 0) : undef;
		my $label = $SERVICE_LABEL{$tag} || $tag;
		my $inst = $installed->($tag);
		my $gone = defined $inst && !$$inst && $imported > 0;
		return { tag => $tag, name => $label, installed => $inst, albums => $imported, import_enabled => (defined $importEnabled ? ($importEnabled ? \1 : \0) : undef),
			%{ $gone ? goneSay($label, $imported) : sayFor($label, $imported, $onlineOn, $importEnabled) }, ($gone ? (clear => \1) : ()) };
	};
	return {
		online_library => (defined $onlineOn ? ($onlineOn ? \1 : \0) : undef),
		services => [ (grep { !(defined $_->{installed} && !${ $_->{installed} }) || $_->{albums} > 0 } $service->('qobuz', $counts{qobuz}, $prefs->{qobuz}), $service->('tidal', $counts{tidal}, $prefs->{tidal})),
			# Spotty's and Music247e's imports have no Online Music Library switch to read: listed once they have albums.
			(grep { $_->{albums} > 0 } $service->('spotty', $counts{spotty}, undef), $service->('music247e', $counts{music247e}, undef)) ],
		import_purchases => (defined $prefs->{purchases} ? ($prefs->{purchases} ne '1' ? \1 : \0) : undef),
		local_albums => $counts{local},
		index_built_at => $builtAt,
	};
}

1;
