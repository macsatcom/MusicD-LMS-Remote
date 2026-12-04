package Plugins::MallardHelper::ApiLmsPlugins;

# LYRION'S PLUGINS, SERVED BY LYRION (bug-list item 70, Step 5) — lib/lms-settings-routes.js's plugin routes, done by
# LmsPlugins.pm with Lyrion's own functions instead of its page:
#   GET  /mallard/api/lms/plugins              the list (risk, restart, repos, enabled, disabled, available, updates)
#   POST /mallard/api/lms/plugins              { name, action: install|update|remove|enable|disable } → the list after it
#   POST /mallard/api/lms/plugins/accept-risk  { accept: true } — Lyrion's third-party warning, only on the person's own tap
#   POST /mallard/api/lms/plugins/repos        { add } | { remove } a repository's .xml address
#   POST /mallard/api/lms/restart              { ok: true }, then Lyrion restarts (after its downloads, as its page does)
#   GET  /mallard/api/lms/helper               this plugin as the apps' Plugins row shows it (lib/lmshelper.js's shape)
#   GET  /mallard/api/lms/plugin-updates       { updates: [{ name, title, version }], restart } — Home's toast (owner, item 12):
#        Lyrion's plugin updates, read at most every 30 minutes (each read fetches every repository); restart is live
#   POST /mallard/api/lms/plugin-updates/apply every update Lyrion offers, downloaded, then Lyrion restarted (the toast's
#        Restart LMS) — { ok: true } before the restart ends the connection
# Mallard never removes ITSELF here (the apps would lose what answers them): that is done on Lyrion's own page.

use strict;
use utf8;
use Time::HiRes ();
use Plugins::MallardHelper::JS;
use Plugins::MallardHelper::LmsPlugins;

use constant SELF => 'MallardHelper';
use constant PUBLIC_REPO => 'https://meltface-80.github.io/MusicD-LMS-Remote/helper/repo.xml';
# the TEST channel (lib/lmshelper.js TEST): dev's rolling pre-release
use constant TEST_REPO => 'https://github.com/meltface-80/MusicD-LMS-Remote/releases/download/mallard-helper-test/repo.xml';
my %ACTIONS = map { ($_ => 1) } qw(install update remove enable disable);
my $busy = 0;   # one change at a time, as the server's serial queue
my @queue;

sub routes { ('lms/plugins' => \&_list, 'lms/helper' => \&_helper, 'lms/plugin-updates' => \&_updates) }
sub posts { ('lms/plugins' => \&_change, 'lms/plugins/accept-risk' => \&_accept, 'lms/plugins/repos' => \&_repos, 'lms/restart' => \&_restart,
	'lms/plugin-updates/apply' => \&_apply) }

sub _L { 'Plugins::MallardHelper::LmsPlugins' }
sub _risky { $_[0]->(409, { error => "Accept LMS's plugin warning first", risk => \1 }) }
sub _serial {
	my $fn = shift;
	push @queue, $fn;
	return if $busy;
	my $next; $next = sub { my $f = shift @queue or do { $busy = 0; undef $next; return }; $busy = 1; $f->(sub { $next->() }) };
	$next->();
}
sub _changed { Plugins::MallardHelper::ApiServices::forget(); forgetUpdates() }   # the side menu's plugins and Home's toast asked again

# Home's toast (owner, item 12): what Lyrion offers, kept 30 minutes; whether a restart is due, as it is now.
my $updates;   # { at, list }
use constant UPDATES_FOR => 30 * 60;
sub forgetUpdates { undef $updates }
sub updatesOf { my $page = shift; [ map { +{ name => $_->{name}, title => $_->{title}, version => $_->{version} } } @{ $page->{updates} || [] } ] }
sub _updates {
	my ($q, $done) = @_;
	my $reply = sub { $done->(200, { updates => $updates->{list}, restart => (Plugins::MallardHelper::LmsPlugins::restartDue() ? \1 : \0) }) };
	return $reply->() if $updates && time() - $updates->{at} < UPDATES_FOR;
	Plugins::MallardHelper::LmsPlugins::page(undef, sub { $updates = { at => time(), list => updatesOf(shift) }; $reply->() });
}

# The toast's Restart LMS: each offered update downloaded (one at a time, as Lyrion's page does it), then the restart,
# which waits for the downloads. Only Lyrion's own updates: nothing installed or removed that the person didn't have.
sub _apply {
	my ($q, $done) = @_;
	_serial(sub {
		my $free = shift;
		Plugins::MallardHelper::LmsPlugins::page(undef, sub {
			my $page = shift;
			if ($page->{risk}) { $free->(); return _risky($done) }
			my @names = map { $_->{name} } @{ $page->{updates} || [] };
			my $next; $next = sub {
				my $n = shift @names;
				if (!defined $n) { undef $next; $free->(); forgetUpdates(); return _restart({}, $done) }
				my ($p) = grep { $_->{name} eq $n } @{ $page->{enabled} }, @{ $page->{disabled} };
				Plugins::MallardHelper::LmsPlugins::page({ name => $n, action => 'update', kind => ($p && $p->{kind}) || 'install' }, sub { $next->() });
			};
			$next->();
		});
	});
}

sub _list { my ($q, $done) = @_; Plugins::MallardHelper::LmsPlugins::page(undef, sub { my $page = shift; $updates = { at => time(), list => updatesOf($page) } unless $page->{risk}; $done->(200, Plugins::MallardHelper::LmsPlugins::publicList($page)) }) }

sub _change {
	Plugins::MallardHelper::ApiUpdate::forget();   # what Lyrion offers may change: the kept update status read again
	my ($q, $done) = @_;
	my ($name, $action) = @$q{qw(name action)};
	return $done->(400, { error => 'name required' }) unless defined $name && !ref $name && $name =~ /^[A-Za-z0-9_.-]{1,80}\z/;
	return $done->(400, { error => 'action must be one of ' . join(', ', qw(install update remove enable disable)) }) unless defined $action && !ref $action && $ACTIONS{$action};
	_serial(sub {
		my $free = shift;
		my $end = sub { $done->(@_); $free->() };
		Plugins::MallardHelper::LmsPlugins::page(undef, sub {
			my $page = shift;
			return _risky($end) if $page->{risk};
			return $end->(200, Plugins::MallardHelper::LmsPlugins::publicList($page))
				if ($action eq 'update' || $action eq 'install') && $page->{restart} && Plugins::MallardHelper::LmsPlugins::waits($name);
			my ($p) = grep { $_->{name} eq $name } @{ $page->{enabled} }, @{ $page->{disabled} }, @{ $page->{available} };
			my $kind = $p ? ($p->{kind} || 'install') : 'install';
			if ($action eq 'update') { return $end->(400, { error => "No update for $name" }) unless grep { $_->{name} eq $name } @{ $page->{updates} } }
			else {
				return $end->(400, { error => "LMS doesn't list a plugin called $name" }) unless $p;
				return $end->(400, { error => "$p->{title} is part of LMS: enable it instead" }) if $action eq 'install' && $kind ne 'install';
				return $end->(400, { error => "$p->{title} can't be switched off, only removed" }) if $action eq 'disable' && $kind eq 'install';
				return $end->(400, { error => "$p->{title} is part of LMS: disable it instead" }) if $action eq 'remove' && $kind eq 'manual';
				return $end->(400, { error => "Mallard can't be removed from here: remove it on Lyrion's own Plugins page" }) if $action eq 'remove' && $name eq SELF;
			}
			Plugins::MallardHelper::LmsPlugins::page({ name => $name, action => $action, kind => $kind }, sub {
				_changed();
				$end->(200, Plugins::MallardHelper::LmsPlugins::publicList(shift));
			});
		});
	});
}

sub _accept {
	Plugins::MallardHelper::ApiUpdate::forget();   # what Lyrion offers may change: the kept update status read again
	my ($q, $done) = @_;
	return $done->(400, { error => 'accept:true required' }) unless Plugins::MallardHelper::JS::isBool($q->{accept}) && ${ $q->{accept} };
	Plugins::MallardHelper::LmsPlugins::acceptRisk() if Plugins::MallardHelper::LmsPlugins::risk();
	_list($q, $done);
}

sub _repos {
	Plugins::MallardHelper::ApiUpdate::forget();   # what Lyrion offers may change: the kept update status read again
	my ($q, $done) = @_;
	my $ok = sub { my $v = shift; defined $v && !ref $v && !Plugins::MallardHelper::JS::isBool($v) && length($v) > 0 && length($v) <= 500 };   # a string, 1-500
	my ($add, $remove) = map { $ok->($_) ? Plugins::MallardHelper::JS::str($_) : undef } map { $q->{$_} } qw(add remove);
	return $done->(400, { error => 'add or remove (a repository address) required' }) unless defined $add || defined $remove;
	return _risky($done) if Plugins::MallardHelper::LmsPlugins::risk();
	my $u = Plugins::MallardHelper::JS::trim(defined $add ? $add : $remove);
	$u =~ s/[^A-Za-z0-9_]*\z//;   # \W*$
	my $have = grep { $_ eq $u } @{ Plugins::MallardHelper::LmsPlugins::repos() };
	if (defined $add) {
		return $done->(400, { error => 'A repository is the address of its .xml file (http:// or https://, ending .xml)' }) unless $u =~ m{^https?://\S*\.xml}i;
		Slim::Utils::ExtensionsManager->addRepo({ repo => $u }) unless $have;
	} else {
		return $done->(400, { error => "LMS doesn't list that repository" }) unless $have;
		Slim::Utils::ExtensionsManager->removeRepo({ repo => $u });
	}
	forgetUpdates();   # another repository: other updates
	_list($q, $done);
}

sub _restart {
	Plugins::MallardHelper::ApiUpdate::forget();   # what Lyrion offers may change: the kept update status read again
	my ($q, $done) = @_;
	my $due = Plugins::MallardHelper::LmsPlugins::restartDue();
	eval { Plugins::MallardHelper::Restarts::asked('the app') };   # and who plays now, whom it is about to stop (item 191)
	$done->(200, { ok => \1 });   # first: the restart ends this connection
	_changed();
	Slim::Utils::Timers::setTimer(undef, Time::HiRes::time() + 1, sub {
		if ($due) { eval { Slim::Web::Settings::Server::Plugins->restartServer({ restart => 1 }, 1) } }   # waits for downloads
		elsif (main::canRestartServer()) { main::restartServer() }
	});
}

# The repository Mallard is followed by: the test channel when Lyrion lists it, else the public one.
sub repoFor { my $repos = shift || []; (grep { $_ eq TEST_REPO } @$repos) ? TEST_REPO : PUBLIC_REPO }

sub _helper {
	my ($q, $done) = @_;
	my $v = Plugins::MallardHelper::Plugin::VERSION();
	Plugins::MallardHelper::LmsPlugins::page(undef, sub {
		my $page = shift;
		my $repo = repoFor($page->{repos});
		my ($u) = grep { $_->{name} eq SELF } @{ $page->{updates} };
		$done->(200, { repo => $repo, installed => \1, version => $v, running => $v, update => ($u ? \1 : \0), offered => ($u ? $u->{version} : undef),
			behind => \0, added => ((grep { $_ eq $repo } @{ $page->{repos} }) ? \1 : \0),
			waiting => ($page->{restart} && Plugins::MallardHelper::LmsPlugins::waits(SELF) ? \1 : \0) });
	});
}

1;
